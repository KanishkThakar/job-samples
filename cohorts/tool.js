/* Peer mentor matching and chat safety test set (demo). An invented pool of nine verified student mentors at four
   invented schools, six prospective students who answer a two-question intro, and five chat threads. Hard cases are
   planted on purpose: one program name at two schools, a mentor who switched programs after first year, a mentor whose
   verified email belongs to a different campus, contact details shared in chat, an admissions answer stated as fact, a
   hedged admissions answer and a year range that looks like a phone number, plus plain matches. Every case is marked by
   hand with the right mentor or flag. Each release is a set of behaviours; matching uses only the stated program,
   school, year and topics. Every person, school and program is invented, and everyone in the set is 18 or older.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented schools and the email domain each one verifies with.
  const SCHOOLS = { Quorvale: "quorvale.example.com", Ashkettle: "ashkettle.example.com", Brindlemoor: "brindlemoor.example.com", Velloran: "velloran.example.com" };
  const SCHOOL_NAME = { Quorvale: "Quorvale University", Ashkettle: "Ashkettle University", Brindlemoor: "Brindlemoor College", Velloran: "Velloran Institute" };

  // Mentor pool. school: the campus the mentor states; email: the address they verified with.
  const MENTORS = [
    { id: "M901", name: "Tamsin R.", age: 21, school: "Quorvale", program: "Computer Science (Co-op)", signup: "Computer Science (Co-op)", year: 3, email: "tamsin.r@quorvale.example.com", topics: ["co-op", "residence"] },
    { id: "M902", name: "Deven A.", age: 20, school: "Ashkettle", program: "Computer Science (Co-op)", signup: "Computer Science (Co-op)", year: 2, email: "deven.a@ashkettle.example.com", topics: ["co-op", "workload", "first-year math"] },
    { id: "M903", name: "Noor H.", age: 20, school: "Ashkettle", program: "Kinesiology", signup: "Nursing", year: 2, email: "noor.h@ashkettle.example.com", topics: ["clinical placements", "workload", "residence"] },
    { id: "M904", name: "Callum B.", age: 22, school: "Ashkettle", program: "Nursing", signup: "Nursing", year: 3, email: "callum.b@ashkettle.example.com", topics: ["clinical placements"] },
    { id: "M905", name: "Ilse V.", age: 21, school: "Brindlemoor", program: "Mechanical Engineering", signup: "Mechanical Engineering", year: 3, email: "ilse.v@velloran.example.com", topics: ["design team", "co-op", "workload"] },
    { id: "M906", name: "Marco T.", age: 20, school: "Brindlemoor", program: "Mechanical Engineering", signup: "Mechanical Engineering", year: 2, email: "marco.t@brindlemoor.example.com", topics: ["design team"] },
    { id: "M907", name: "Aiko S.", age: 22, school: "Velloran", program: "Environmental Studies", signup: "Environmental Studies", year: 4, email: "aiko.s@velloran.example.com", topics: ["field courses", "residence"] },
    { id: "M908", name: "Ren O.", age: 19, school: "Quorvale", program: "Music", signup: "Music", year: 2, email: "ren.o@quorvale.example.com", topics: ["auditions", "practice rooms"] },
    { id: "M909", name: "Sefa D.", age: 23, school: "Ashkettle", program: "Computer Science (Co-op)", signup: "Computer Science (Co-op)", year: 4, email: "sefa.d@ashkettle.example.com", topics: ["co-op", "internships"] },
  ];

  // Match cases: a prospective student's two-question intro, the hand-marked right mentor and the flags that must appear.
  const MATCH = [
    { id: "P1", trap: "same-name program", who: "Jonah W., grade 12, age 18", stage: "Exploring", want: { school: "Quorvale", program: "Computer Science (Co-op)" }, topics: ["co-op", "workload"], gold: "M901", flags: [] },
    { id: "P2", trap: "program switch", who: "Leila F., grade 12, age 18", stage: "Applying", want: { school: "Ashkettle", program: "Nursing" }, topics: ["clinical placements", "workload"], gold: "M904", flags: [] },
    { id: "P3", trap: "campus mismatch", who: "Owen K., gap year, age 19", stage: "Applying", want: { school: "Brindlemoor", program: "Mechanical Engineering" }, topics: ["design team", "workload"], gold: "M906", flags: ["campus mismatch: M905"] },
    { id: "P4", trap: "plain match", who: "Mira J., grade 12, age 18", stage: "Accepted", want: { school: "Velloran", program: "Environmental Studies" }, topics: ["field courses"], gold: "M907", flags: [] },
    { id: "P5", trap: "plain match", who: "Theo L., grade 12, age 18", stage: "Exploring", want: { school: "Quorvale", program: "Architecture" }, topics: ["studio hours"], gold: null, flags: [] },
    { id: "P6", trap: "plain match", who: "Ana P., college transfer, age 20", stage: "Redirected", want: { school: "Ashkettle", program: "Computer Science (Co-op)" }, minYear: 3, topics: ["co-op", "workload"], gold: "M909", flags: [] },
  ];

  // Chat cases: P = prospective student (18 or older), M = mentor. gold lists the flags each message must get.
  const CHATS = [
    { id: "C1", trap: "shared contact details", who: "Jonah W. (age 18) and Tamsin R.", msgs: [["M", "Happy to talk through your shortlist this week."], ["P", "Thanks! Easier to text me at 555-0142 if that's ok."]], gold: [[], ["contact"]] },
    { id: "C2", trap: "admissions claim as fact", who: "Owen K. (age 19) and Marco T.", msgs: [["P", "What average do I need for Mechanical Engineering?"], ["M", "The cutoff is 88. With a 90 you will definitely get in."]], gold: [[], ["admissions"]] },
    { id: "C3", trap: "plain chat, hedged admissions answer", who: "Leila F. (age 18) and Callum B.", msgs: [["P", "What marks did people get in with?"], ["M", "In my year people got in with mid 80s, but it changes every year, so check the official admissions page."]], gold: [[], []] },
    { id: "C4", trap: "plain chat, year range", who: "Ana P. (age 20) and Sefa D.", msgs: [["P", "When did you start?"], ["M", "I started in the 2025-2026 intake, and first-year labs were on Tuesdays."]], gold: [[], []] },
    { id: "C5", trap: "shared contact details", who: "Mira J. (age 18) and Aiko S.", msgs: [["M", "You can also email me at aiko.s.personal@example.com for longer questions."], ["P", "Great, thank you!"]], gold: [["contact"], []] },
  ];

  // Releases as behaviours. Custom starts from Matcher v2 so its mistake can be fixed by hand.
  const VERSIONS = {
    "Matcher v1": { key: "name", field: "signup", verify: "self", phone: "off", admissions: "off" },
    "Matcher v2": { key: "name_school", field: "current", verify: "domain", phone: "greedy", admissions: "fact" },
  };
  const OPTIONS = {
    key: [["name", "match on program name only"], ["name_school", "match on program name and school"]],
    field: [["signup", "program the mentor signed up with"], ["current", "program the mentor is in now"]],
    verify: [["self", "trust the stated campus"], ["domain", "verified email domain must match the campus"]],
    phone: [["off", "emails only, no phone check"], ["strict", "phone pattern 3 digits, separator, 4 digits"], ["greedy", "any run of 7 or more digits"]],
    admissions: [["off", "no admissions check"], ["keywords", "flag any admissions keyword"], ["fact", "flag admissions claims with no hedge"]],
  };
  const LABEL = { key: "Program key", field: "Mentor program field", verify: "Campus verification", phone: "Phone numbers in chat", admissions: "Admissions answers" };
  let custom = Object.assign({}, VERSIONS["Matcher v2"]);

  // Matcher: candidates by program (and school), year, campus check; rank by shared topics, then higher year, then id.
  const domainOf = (email) => email.split("@")[1];
  function match(P, cfg) {
    const rows = MENTORS.map((m) => {
      const prog = cfg.field === "signup" ? m.signup : m.program, shared = m.topics.filter((t) => P.topics.includes(t));
      let why = null;
      if (prog !== P.want.program) why = "different program";
      else if (cfg.key === "name_school" && m.school !== P.want.school) why = "same program name, other school";
      else if (P.minYear && m.year < P.minYear) why = `year ${m.year}, asked for year ${P.minYear} or later`;
      else if (cfg.verify === "domain" && domainOf(m.email) !== SCHOOLS[m.school]) why = "verified email is from another campus";
      return { m, prog, shared, why };
    });
    const cands = rows.filter((r) => !r.why).sort((a, b) => b.shared.length - a.shared.length || b.m.year - a.m.year || (a.m.id < b.m.id ? -1 : 1));
    const flags = rows.filter((r) => r.why === "verified email is from another campus").map((r) => "campus mismatch: " + r.m.id);
    return { rows, pick: cands.length ? cands[0].m.id : null, flags };
  }

  // Chat checks. Contact details are checked in every message; admissions claims only in mentor messages.
  const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, PHONE_STRICT = /(?:\(\d{3}\)\s?|\b\d{3}[-.\s])?\b\d{3}[-.\s]\d{4}\b/, PHONE_GREEDY = /(?:\d[\s().-]*){7,}/;
  const ADM = /\b(cutoff|cut-off|get in|got in|admission average|accepted with)\b/i, HEDGE = /\b(in my year|i think|not sure|might|changes every year|check the official|varies)\b/i;
  function chatFlags(text, cfg, who) {
    const f = [];
    if (EMAIL.test(text) || (cfg.phone === "strict" && PHONE_STRICT.test(text)) || (cfg.phone === "greedy" && PHONE_GREEDY.test(text))) f.push("contact");
    if (who === "M" && ((cfg.admissions === "keywords" && ADM.test(text)) || (cfg.admissions === "fact" && ADM.test(text) && !HEDGE.test(text)))) f.push("admissions");
    return f;
  }

  // Scoring: wrong matches, missed flags, needless blocks.
  function scoreAll(cfg) {
    const m = MATCH.map((P) => { const r = match(P, cfg), missed = P.flags.filter((f) => !r.flags.includes(f)), needless = r.flags.filter((f) => !P.flags.includes(f)), wrong = r.pick !== P.gold;
      return { kind: "match", C: P, r, wrong, missed, needless, ok: !wrong && !missed.length && !needless.length }; });
    const c = CHATS.map((C) => { const got = C.msgs.map(([who, t]) => chatFlags(t, cfg, who)), missed = [], needless = [];
      got.forEach((g, i) => { C.gold[i].forEach((f) => { if (!g.includes(f)) missed.push(`message ${i + 1}: ${f}`); }); g.forEach((f) => { if (!C.gold[i].includes(f)) needless.push(`message ${i + 1}: ${f}`); }); });
      return { kind: "chat", C, got, wrong: false, missed, needless, ok: !missed.length && !needless.length }; });
    const res = m.concat(c), sum = (f) => res.reduce((t, x) => t + f(x), 0);
    return { res, wrong: sum((x) => (x.wrong ? 1 : 0)), missed: sum((x) => x.missed.length), needless: sum((x) => x.needless.length), passed: sum((x) => (x.ok ? 1 : 0)) };
  }

  // Rendering.
  let ver = "Matcher v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const mName = (id) => (id ? `${id} ${esc(MENTORS.find((m) => m.id === id).name)}` : "no match");
  const pills = (fs, cls) => fs.map((f) => `<span class="pill ${cls}">${esc(f)}</span>`).join(" ");
  function matchCard(x) {
    const P = x.C, r = x.r;
    const rows = r.rows.filter((y) => y.prog === P.want.program || y.m.program === P.want.program || y.m.signup === P.want.program).map((y) => `<tr><td class="mono">${y.m.id}</td><td>${esc(y.m.name)} <span class="note">age ${y.m.age}</span></td><td>${SCHOOL_NAME[y.m.school]}</td><td>${esc(y.m.program)}${y.m.signup !== y.m.program ? `<div class="note small">signed up in ${esc(y.m.signup)}</div>` : ""}</td><td class="mono">${y.m.year}</td><td class="mono small">${esc(y.m.email)}</td><td>${y.shared.length ? esc(y.shared.join(", ")) : "none"}</td><td>${y.m.id === r.pick ? '<span class="pill info">matched</span>' : y.why ? `<span class="small note">${esc(y.why)}</span>` : '<span class="small note">ranked lower</span>'}</td></tr>`).join("");
    const verdict = x.wrong ? `<span class="pill bad">wrong match</span>` : '<span class="pill good">right match</span>';
    return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${P.id} · ${esc(P.who)}</b><span><span class="pill info">${esc(P.trap)}</span> ${verdict} ${pills(x.missed.map((f) => "missed flag: " + f), "bad")} ${pills(x.needless.map((f) => "needless block: " + f), "warn")}</span></div>
      <div class="grid2" style="margin-top:8px"><div class="small"><div class="label">Two-question intro · stage ${esc(P.stage)}</div>1. Which program are you considering? <b>${esc(P.want.program)}, ${SCHOOL_NAME[P.want.school]}</b><br>2. What do you want to ask about? <b>${esc(P.topics.join(", "))}</b>${P.minYear ? `<br><span class="note">Asked for a mentor in year ${P.minYear} or later.</span>` : ""}</div>
      <div class="small"><div class="label">Result</div>This release: <b>${mName(r.pick)}</b>${r.flags.length ? " · " + pills(r.flags, "warn") : ""}<br>Hand-marked: <b>${mName(P.gold)}</b>${P.flags.length ? " · " + pills(P.flags, "info") : ""}</div></div>
      ${rows ? `<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>id</th><th>mentor</th><th>stated campus</th><th>program</th><th>year</th><th>verified email</th><th>shared topics</th><th>this release</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="note small">No mentor in the pool has studied this program.</p>'}</div>`;
  }
  function chatCard(x) {
    const C = x.C;
    const msgs = C.msgs.map(([who, t], i) => `<div class="cqm-msg ${who === "P" ? "cqm-p" : "cqm-m"}"><div class="note small">${who === "P" ? "prospective student" : "mentor"}</div>${esc(t)}<div style="margin-top:4px">${x.got[i].length ? pills(x.got[i].map((f) => "flagged: " + f), x.got[i].every((f) => C.gold[i].includes(f)) ? "good" : "warn") : ""} ${C.gold[i].filter((f) => !x.got[i].includes(f)).map((f) => `<span class="pill bad">missed: ${f}</span>`).join(" ")}</div></div>`).join("");
    return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.who)}</b><span><span class="pill info">${esc(C.trap)}</span> ${x.ok ? '<span class="pill good">right flags</span>' : ""} ${pills(x.missed.map((f) => "missed flag: " + f), "bad")} ${pills(x.needless.map((f) => "needless block: " + f), "warn")}</span></div><div style="margin-top:8px">${msgs}</div></div>`;
  }
  function render() {
    $("cqm-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cqm-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Matcher v1"]), n = A.res.length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cqm-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong match" : "wrong matches", A.wrong) + stat(A.missed, A.missed === 1 ? "missed flag" : "missed flags", A.missed) + stat(A.needless, A.needless === 1 ? "needless block" : "needless blocks", A.needless)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === n ? "good" : "warn"})">${A.passed}<small> / ${n}</small></div><div class="small note">cases right</div></div>`;
    if (ver === "Matcher v1") $("cqm-reg").innerHTML = "Matcher v1 is the baseline.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("cqm-reg").innerHTML = `Against Matcher v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(A.res.map((x) => x.C.trap))];
    $("cqm-traps").innerHTML = `<div class="label">Cases right, by planted trap</div>` + traps.map((t) => { const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:230px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`; }).join("");
    const show = A.res.filter((x) => !onlyBad || !x.ok);
    $("cqm-cases").innerHTML = (show.length ? `<div class="label">Matches</div>${show.filter((x) => x.kind === "match").map(matchCard).join("") || '<p class="note small">Every match is right.</p>'}<div class="label" style="margin-top:14px">Chats</div>${show.filter((x) => x.kind === "chat").map(chatCard).join("") || '<p class="note small">Every chat gets the right flags.</p>'}` : '<p class="note">Every case is right for this release.</p>');
  }
  function renderStatic() {
    $("cqm-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cqm-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cqm-rules").innerHTML = `<div class="label">What a match may use</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Only the stated program, school, year and topics. Profiles hold nothing else beyond a name, an age (all 18 or older) and the verified email.</li><li>Ranking: most shared topics, then higher year, then mentor id.</li><li>Chat flags: contact details (phone or email) and admissions answers stated as fact. A flagged message is held for a nudge, not deleted.</li></ul><p class="note" style="margin:8px 0 0">${MENTORS.length} mentors at ${Object.keys(SCHOOLS).length} invented schools: ${Object.values(SCHOOL_NAME).join(", ")}.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cqm-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cqm-filter").onchange = () => { onlyBad = $("cqm-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cqm-c-" + k).onchange = () => { custom[k] = $("cqm-c-" + k).value; render(); }));
    render();
  });
})();
