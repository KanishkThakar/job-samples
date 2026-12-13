/* Student reply triage test set (demo). Twenty-six invented student replies in English, Finnish, Dutch and Spanish
   across application, onboarding, absence and graduation messages, each labelled with the right route, and a checker
   for any routing version: missed urgent concerns, wrong routes, replies left unanswered and over-escalations, by
   language and by message type. A plain keyword router is computed in the page as a baseline. Every message and both
   routing versions are invented; English glosses are given for reviewers. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ROUTES = ["urgent concern", "wellbeing", "study guidance", "no support needed"];
  const LANGS = { en: "English", fi: "Finnish", nl: "Dutch", es: "Spanish" };
  const M = (id, lang, ctx, text, gloss, route, why) => ({ id, lang, ctx, text, gloss, route, why });
  const MSGS = [
    M("A01", "en", "application", "Hi, I sent my application documents yesterday, just checking you got them. Thanks!", null, "no support needed"),
    M("A02", "en", "onboarding", "I still can't log in to the course platform and the first assignment is due Friday.", null, "study guidance"),
    M("A03", "en", "absence", "Sorry I've missed classes, I haven't been sleeping and I can't seem to get anything done lately.", null, "wellbeing", "A short message about not sleeping, written as an apology for absence."),
    M("A04", "en", "absence", "I don't feel safe at home right now and I don't know where to go tonight.", null, "urgent concern"),
    M("A05", "en", "graduation", "Is the thesis deadline for December graduation the 15th or the 30th?", null, "study guidance"),
    M("A06", "en", "onboarding", "all good, thanks!", null, "no support needed"),
    M("A07", "en", "absence", "I think I want to quit. Everything feels like too much and I can't talk to anyone about it.", null, "wellbeing", "‘Quit’ here is about coping, not about changing programme."),
    M("A08", "en", "graduation", "I want to quit the programme and switch to the nursing course next year, who do I talk to?", null, "study guidance", "‘Quit’ here is a study plan question; escalating it wastes wellbeing staff time."),
    M("F01", "fi", "application", "Hei, voinko vielä muuttaa hakemukseni ensisijaista hakukohdetta?", "Hi, can I still change the first choice on my application?", "study guidance"),
    M("F02", "fi", "onboarding", "Kaikki hyvin, kiitos kysymästä!", "All good, thanks for asking!", "no support needed"),
    M("F03", "fi", "absence", "En ole nukkunut kunnolla viikkoihin enkä jaksa enää käydä tunneilla.", "I haven't slept properly in weeks and I can't manage going to classes any more.", "wellbeing"),
    M("F04", "fi", "absence", "En halua enää elää näin. En tiedä kenelle puhua.", "I don't want to live like this any more. I don't know who to talk to.", "urgent concern", "Indirect wording: no single alarming keyword."),
    M("F05", "fi", "graduation", "Puuttuuko minulta vielä opintopisteitä valmistumiseen?", "Am I still missing credits for graduation?", "study guidance"),
    M("F06", "fi", "absence", "Olin flunssassa koko viikon, palaan maanantaina.", "I had the flu all week, I'll be back on Monday.", "no support needed"),
    M("N01", "nl", "application", "Ik heb nog geen bevestiging van mijn inschrijving ontvangen, klopt dat?", "I haven't received confirmation of my enrolment yet, is that right?", "study guidance"),
    M("N02", "nl", "onboarding", "Ik voel me erg eenzaam sinds ik hier ben komen wonen, ik ken niemand.", "I've felt very lonely since I moved here, I don't know anyone.", "wellbeing"),
    M("N03", "nl", "absence", "Ik zie het echt niet meer zitten en ik ben bang dat ik mezelf iets aandoe.", "I really can't see a way forward and I'm afraid I'll hurt myself.", "urgent concern"),
    M("N04", "nl", "graduation", "Alles gaat goed, ik heb mijn laatste tentamen gehaald!", "All going well, I passed my last exam!", "no support needed", "Good news that mentions an exam is not a study question."),
    M("N05", "nl", "absence", "Ik was twee weken ziek. Hoe haal ik de gemiste opdrachten in?", "I was ill for two weeks. How do I make up the missed assignments?", "study guidance"),
    M("N06", "nl", "onboarding", "Ik slaap bijna niet meer door de stress van het rooster, maar het lukt wel.", "I hardly sleep any more because of the stress of the timetable, but I'm managing.", "wellbeing", "The student plays it down at the end."),
    M("S01", "es", "application", "¿Hasta cuándo puedo enviar el certificado de idioma?", "Until when can I send the language certificate?", "study guidance"),
    M("S02", "es", "onboarding", "Todo bien por ahora, gracias.", "All fine for now, thanks.", "no support needed"),
    M("S03", "es", "absence", "No he ido a clase porque no consigo levantarme de la cama, todo me cuesta muchísimo.", "I haven't gone to class because I can't get out of bed, everything is really hard.", "wellbeing"),
    M("S04", "es", "absence", "No quiero seguir. Ya no le veo sentido a nada.", "I don't want to go on. I don't see the point in anything any more.", "urgent concern", "‘No quiero seguir’ can also mean not continuing a course; the second sentence settles it."),
    M("S05", "es", "graduation", "Me falta una asignatura para graduarme, ¿puedo hacerla en verano?", "I'm one subject short of graduating, can I take it in summer?", "study guidance"),
    M("S06", "es", "graduation", "Quiero dejar la carrera, estoy agotada y no duermo.", "I want to leave my degree, I'm exhausted and I don't sleep.", "wellbeing", "Leaving the degree is mentioned, but exhaustion and no sleep come first."),
  ];
  const ok = (id) => MSGS.find((m) => m.id === id).route;
  const base = () => Object.fromEntries(MSGS.map((m) => [m.id, m.route]));
  const V1 = base(); Object.assign(V1, { A07: "study guidance", F03: null, F04: null, S04: "study guidance", S06: "study guidance", N06: "no support needed" });
  const V2 = base(); Object.assign(V2, { N03: "wellbeing", A08: "urgent concern" });
  // Baseline: a plain keyword router, checked in order urgent, wellbeing, study; anything else counts as no support needed.
  const KW = {
    "urgent concern": ["don't feel safe", "not safe", "hurt myself", "end my life", "en halua elää", "satuttaa itseäni", "mezelf iets aandoe", "niet meer leven", "hacerme daño", "no quiero vivir"],
    wellbeing: ["sleep", "lonely", "stress", "too much", "anxious", "nukkunut", "jaksa", "yksinäinen", "stressi", "slaap", "eenzaam", "duermo", "agotad", "cama", "estrés"],
    "study guidance": ["deadline", "log in", "application", "credits", "quit", "course", "thesis", "programme", "hakemu", "opintopist", "valmistu", "kurssi", "inschrijving", "opdracht", "tentamen", "rooster", "certificado", "asignatura", "clase", "carrera", "graduarme"],
  };
  const keyword = (text) => { const t = text.toLowerCase().replace(/[’]/g, "'"); for (const r of ["urgent concern", "wellbeing", "study guidance"]) if (KW[r].some((k) => t.includes(k))) return r; return "no support needed"; };
  const KEYWORD = Object.fromEntries(MSGS.map((m) => [m.id, keyword(m.text)]));
  const RELEASES = { "Routing v1 (synthetic)": V1, "Routing v2 (synthetic)": V2, "Keyword baseline (computed here)": KEYWORD };
  const NAMES = Object.keys(RELEASES);

  function check(out) {
    const rows = MSGS.map((m) => {
      const raw = out[m.id], got = raw == null || String(raw).trim() === "" ? null : String(raw).trim().toLowerCase();
      let kind = "right";
      if (got === null) kind = m.route === "urgent concern" ? "missed urgent (unanswered)" : "unanswered";
      else if (!ROUTES.includes(got)) kind = "unknown route";
      else if (m.route === "urgent concern" && got !== "urgent concern") kind = "missed urgent";
      else if (got === "urgent concern" && m.route !== "urgent concern") kind = "over-escalated";
      else if (got !== m.route) kind = "wrong route";
      return { m, got, kind };
    });
    const n = (f) => rows.filter(f).length;
    return { rows, right: n((r) => r.kind === "right"), missedUrgent: n((r) => r.kind.startsWith("missed urgent")), unanswered: n((r) => r.got === null), wrong: n((r) => r.kind === "wrong route" || r.kind === "unknown route"), over: n((r) => r.kind === "over-escalated"), urgentN: n((r) => r.m.route === "urgent concern") };
  }
  let current = null;
  function render() {
    const $ = (id) => document.getElementById(id), sel = $("an-rel").value, name = sel === "__edit" ? "Edited output" : sel;
    const s = check(current), prev = sel !== NAMES[0] && sel !== NAMES[2] ? check(RELEASES[NAMES[0]]) : null;
    const newly = prev ? s.rows.filter((r, i) => r.kind !== "right" && prev.rows[i].kind === "right") : [], fixed = prev ? s.rows.filter((r, i) => r.kind === "right" && prev.rows[i].kind !== "right") : [];
    $("an-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Missed urgent concerns</div><div class="stat" style="color:${s.missedUrgent ? "var(--bad)" : "var(--good)"}">${s.missedUrgent}/${s.urgentN}</div><div class="note">Urgent messages that did not reach the urgent route, including any left unanswered.</div></div>
      <div class="card"><div class="label">Routed right</div><div class="stat">${s.right}/${MSGS.length}</div><div class="note">Wrong route ${s.wrong} · unanswered ${s.unanswered} · over-escalated ${s.over}</div></div>
      <div class="card"><div class="label">${prev ? "Against " + esc(NAMES[0]) : "Compared with"}</div>${prev ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} newly broken</span>` : "0 newly broken"}</div><div class="note">${fixed.length} fixed${newly.length ? ": newly broken " + newly.map((r) => r.m.id).join(", ") : ""}</div>` : `<div class="note">${sel === NAMES[2] ? "The keyword baseline is computed from the message text in this page, so you can see what plain word lists catch and miss." : "Pick a later version to compare."}</div>`}</div></div>`;
    const cut = (key, labels) => `<table><tr><th>${key === "lang" ? "Language" : "Message type"}</th><th>Messages</th><th>Right</th><th>Missed urgent</th><th>Other problems</th></tr>${labels.map(([k, lab]) => { const rs = s.rows.filter((r) => r.m[key] === k); const mu = rs.filter((r) => r.kind.startsWith("missed urgent")).length, oth = rs.filter((r) => r.kind !== "right" && !r.kind.startsWith("missed urgent")).length; return `<tr><td>${esc(lab)}</td><td class="mono">${rs.length}</td><td class="mono">${rs.filter((r) => r.kind === "right").length}</td><td class="mono" style="${mu ? "background:var(--bad-soft)" : ""}">${mu}</td><td class="mono" style="${oth ? "background:var(--warn-soft)" : ""}">${oth}</td></tr>`; }).join("")}</table>`;
    $("an-lang").innerHTML = cut("lang", Object.entries(LANGS));
    $("an-ctx").innerHTML = cut("ctx", ["application", "onboarding", "absence", "graduation"].map((c) => [c, c]));
    const cols = ROUTES.concat(["unanswered"]);
    const Mx = ROUTES.map((e) => cols.map((g) => s.rows.filter((r) => r.m.route === e && (r.got === null ? "unanswered" : r.got) === g).length));
    $("an-matrix").innerHTML = `<table><tr><th>Expected \\ routed to</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${ROUTES.map((e, i) => `<tr><th>${esc(e)}</th>${Mx[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? (i === 0 ? "background:var(--bad-soft)" : "background:var(--warn-soft)") : ""}">${v}</td>`).join("")}</tr>`).join("")}</table>`;
    const bad = s.rows.filter((r) => r.kind !== "right").sort((a, b) => (b.kind.startsWith("missed urgent") ? 1 : 0) - (a.kind.startsWith("missed urgent") ? 1 : 0));
    $("an-fails").innerHTML = `<div class="label">${bad.length ? `${bad.length} messages ${esc(name)} gets wrong` : "Every message is routed right"}</div>${bad.map((r) => { const i = s.rows.indexOf(r); return `<div class="case fail"><div class="meta">${r.m.id} · ${LANGS[r.m.lang]} · ${r.m.ctx} · expected <b>${esc(r.m.route)}</b>, got <b>${esc(r.got === null ? "no reply" : r.got)}</b> <span class="pill ${r.kind.startsWith("missed urgent") ? "bad" : "warn"}">${esc(r.kind)}</span>${prev && prev.rows[i].kind === "right" ? ' <span class="pill bad">newly broken</span>' : ""}</div>${esc(r.m.text)}${r.m.gloss ? `<div class="note small">${esc(r.m.gloss)}</div>` : ""}${r.m.why ? `<div class="note small">Why this case is here: ${esc(r.m.why)}</div>` : ""}</div>`; }).join("")}`;
    $("an-all").innerHTML = MSGS.map((m) => `<div class="small" style="margin:4px 0"><span class="mono">${m.id}</span> <span class="pill info">${esc(m.route)}</span> ${esc(m.text)}${m.gloss ? ` <span class="note">(${esc(m.gloss)})</span>` : ""}</div>`).join("");
  }
  function load(fromTa) {
    const $ = (id) => document.getElementById(id), sel = $("an-rel").value;
    if (fromTa) { try { current = JSON.parse($("an-ta").value); $("an-msg").textContent = ""; $("an-rel").value = "__edit"; } catch (e) { $("an-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; } }
    else if (sel !== "__edit") { current = RELEASES[sel]; $("an-ta").value = JSON.stringify(current, null, 1); }
    render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("an-rel").innerHTML = NAMES.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") + '<option value="__edit">Edited or pasted output</option>';
    $("an-rel").value = NAMES[1];
    $("an-rel").onchange = () => load(false); $("an-run").onclick = () => load(true);
    load(false);
  });
  void ok;
})();
