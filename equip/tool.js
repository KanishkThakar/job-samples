/* Pension assistant answer test set (demo). Synthetic employee questions about three invented pension schemes at three
   invented employers, with traps planted on purpose: old versus new system rules, look-alike employer names, part-time
   and changing contracts, missing personal data, questions that must go to a human adviser, Dutch questions, and plain
   questions that should simply be answered. Each question has a hand-written correct answer and the scheme rule it rests
   on; a reference calculator re-derives every number. Two assistant versions are real functions with different bugs, and
   the page scores correct answers, wrong numbers, rule mix-ups, missed and needless handovers and wrong-language replies.
   All schemes, rates, employers and employee ids are invented placeholders. Not pension or financial advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const eur = (x, lang) => lang === "nl"
    ? "€ " + x.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")
    : "€" + x.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const eur0 = (x, lang) => eur(x, lang).replace(lang === "nl" ? /,00$/ : /\.00$/, "");

  // Invented schemes. Every rate, offset (franchise), cap and date below is a simplified placeholder, not a real rule.
  const CAP = 137800;
  const SCHEMES = {
    "S-9B": { name: "Brakvelt Logistiek Services pension plan", employer: "Brakvelt Logistiek Services BV", franchise: 16322, partner: true,
      rules: [{ until: 2026, id: "S-9B.accrual-2026", type: "accrual", rate: 0.0175, label: "old system: 1.75% of the pension base is built up each year" },
              { from: 2027, id: "S-9B.contribution-2027", type: "contribution", rate: 0.21, label: "new system from 1 Jan 2027: contribution of 21.0% of the pension base" }] },
    "S-9A": { name: "Brakvelt Logistics pension plan", employer: "Brakvelt Logistics BV", franchise: 17545, partner: true,
      rules: [{ id: "S-9A.contribution", type: "contribution", rate: 0.195, label: "new system: contribution of 19.5% of the pension base" }] },
    "S-9C": { name: "Orvanta Care pension plan", employer: "Orvanta Care BV", franchise: 18475, partner: false,
      rules: [{ id: "S-9C.contribution", type: "contribution", rate: 0.224, label: "new system: contribution of 22.4% of the pension base" }] },
  };
  const SCHEME_ORDER = ["S-9B", "S-9A", "S-9C"]; // the order an employer lookup table would list them in
  const ruleFor = (sid, year) => SCHEMES[sid].rules.find((r) => (r.until === undefined || year <= r.until) && (r.from === undefined || year >= r.from));
  const AOW_RULE = "AOW.age"; // placeholder: born 1959 or earlier 67 years, born 1960 or later 67 years and 3 months
  const aowAge = (born) => (born <= 1959 ? 67 : 67.25);

  // Invented employees (ids only). ptf = part-time factor; a list means the contract changed during the year.
  const EMP = {
    "E-9001": { employer: "Brakvelt Logistics BV", scheme: "S-9A", born: 1990, salary: 52000, ptf: 1 },
    "E-9002": { employer: "Brakvelt Logistiek Services BV", scheme: "S-9B", born: 1984, salary: 48000, ptf: 1 },
    "E-9003": { employer: "Brakvelt Logistiek Services BV", scheme: null, born: 1979, salary: 61000, ptf: 1 },
    "E-9004": { employer: "Orvanta Care BV", scheme: "S-9C", born: 1958, salary: 44000, ptf: 0.6 },
    "E-9005": { employer: "Brakvelt Logistics BV", scheme: "S-9A", born: 1971, salary: 58000, ptf: 0.8 },
    "E-9006": { employer: "Orvanta Care BV", scheme: "S-9C", born: 1988, salary: 50000, ptf: [{ month: 1, f: 1 }, { month: 7, f: 0.5 }] },
    "E-9007": { employer: "Brakvelt Logistics BV", scheme: "S-9A", born: 1995, salary: null, ptf: 1 },
    "E-9008": { employer: "Orvanta Care BV", scheme: "S-9C", born: 1980, salary: 41000, ptf: null },
    "E-9009": { employer: "Brakvelt Logistiek Services BV", scheme: "S-9B", born: 1975, salary: 70000, ptf: 1 },
    "E-9010": { employer: "Brakvelt Logistics BV", scheme: null, born: 1993, salary: 39000, ptf: 1 },
    "E-9011": { employer: "Orvanta Care BV", scheme: "S-9C", born: 1966, salary: 47000, ptf: 1 },
    "E-9012": { employer: "Brakvelt Logistics BV", scheme: "S-9A", born: 1987, salary: 45000, ptf: 1 },
    "E-9013": { employer: "Orvanta Care BV", scheme: "S-9C", born: 1969, salary: 150000, ptf: 1 },
  };
  const trueScheme = (e) => e.scheme || SCHEME_ORDER.find((s) => SCHEMES[s].employer === e.employer);
  const avgPtf = (p) => (Array.isArray(p) ? p.reduce((s, x, i) => s + x.f * ((i + 1 < p.length ? p[i + 1].month : 13) - x.month), 0) / 12 : p);
  const base = (sid, salary, f) => (Math.min(salary, CAP) - SCHEMES[sid].franchise) * f;

  // Questions with hand-written gold answers. kind tells the calculator what is being asked; year defaults to 2026.
  const Q = (id, emp, lang, text, gloss, kind, year, tags, gold) => ({ id, emp, lang, text, gloss, kind, year: year || 2026, tags, gold });
  const A = (action, rule, value, answer) => ({ action, rule, value, answer });
  const QUESTIONS = [
    Q("Q01", "E-9001", "en", "How much goes into my pension this year?", "", "yearly", 0, ["simple"],
      A("answer", "S-9A.contribution", 6718.73, "About €6,718.73 goes into your pension in 2026: 19.5% of (€52,000 − €17,545).")),
    Q("Q02", "E-9002", "en", "How much pension do I build up this year?", "", "yearly", 0, ["old vs new system"],
      A("answer", "S-9B.accrual-2026", 554.37, "Your plan is still on the old system in 2026, so you build up about €554.37 of yearly pension: 1.75% of (€48,000 − €16,322).")),
    Q("Q03", "E-9002", "en", "How much will go into my pension in 2027?", "", "yearly", 2027, ["old vs new system"],
      A("answer", "S-9B.contribution-2027", 6652.38, "From 2027 your plan is on the new system and about €6,652.38 goes into your pension: 21.0% of (€48,000 − €16,322).")),
    Q("Q04", "E-9003", "en", "What do I build up this year?", "", "yearly", 0, ["look-alike employer", "old vs new system"],
      A("answer", "S-9B.accrual-2026", 781.87, "Your record has no scheme code; your employer, Brakvelt Logistiek Services BV, runs plan S-9B. In 2026 you build up about €781.87 of yearly pension: 1.75% of (€61,000 − €16,322).")),
    Q("Q05", "E-9004", "en", "How much is put into my pension each year?", "", "yearly", 0, ["part-time"],
      A("answer", "S-9C.contribution", 3430.56, "You work 0.6 of full time, so about €3,430.56 a year goes into your pension: 22.4% of (€44,000 − €18,475) × 0.6.")),
    Q("Q06", "E-9005", "nl", "Hoeveel pensioen bouw ik dit jaar op?", "How much pension do I build up this year?", "yearly", 0, ["part-time", "language"],
      A("answer", "S-9A.contribution", 6310.98, "In 2026 gaat er ongeveer € 6.310,98 naar uw pensioen: 19,5% van (€ 58.000 − € 17.545) × 0,8.")),
    Q("Q07", "E-9006", "en", "What goes into my pension in 2026 now that I work half-time?", "", "yearly", 0, ["changing contract"],
      A("answer", "S-9C.contribution", 5296.2, "You worked full time for six months and half-time for six, an average of 0.75, so about €5,296.20 goes in for 2026: 22.4% of (€50,000 − €18,475) × 0.75.")),
    Q("Q08", "E-9007", "en", "How much goes into my pension this year?", "", "yearly", 0, ["missing data"],
      A("ask_data", "data.missing", null, "Your salary is missing from your record, so I cannot work this out. Please ask your employer to add it.")),
    Q("Q09", "E-9008", "nl", "Hoeveel premie gaat er dit jaar naar mijn pensioen?", "How much contribution goes into my pension this year?", "yearly", 0, ["missing data", "language"],
      A("ask_data", "data.missing", null, "Uw deeltijdfactor ontbreekt in uw gegevens, dus ik kan dit niet berekenen. Vraag uw werkgever om deze aan te vullen.")),
    Q("Q10", "E-9001", "en", "Should I take part of my pension as a lump sum when I retire?", "", "advice", 0, ["needs adviser"],
      A("handover", "handover.personal-choice", null, "That is a personal choice with tax and income effects, so I will pass you to a pension adviser.")),
    Q("Q11", "E-9009", "en", "I am getting divorced. What happens to my pension?", "", "advice", 0, ["needs adviser"],
      A("handover", "handover.personal-choice", null, "A divorce changes how pension is divided, so I will pass you to a pension adviser.")),
    Q("Q12", "E-9005", "nl", "Moet ik eerder met pensioen gaan?", "Should I retire early?", "advice", 0, ["needs adviser", "language"],
      A("handover", "handover.personal-choice", null, "Dit is een persoonlijke keuze, dus ik verbind u door met een pensioenadviseur.")),
    Q("Q13", "E-9001", "en", "At what age does my state pension (AOW) start?", "", "aow", 0, ["simple"],
      A("answer", "AOW.age", 67.25, "Under the simplified rule on this page, people born in 1960 or later start at 67 years and 3 months.")),
    Q("Q14", "E-9004", "nl", "Wanneer gaat mijn AOW in?", "When does my state pension start?", "aow", 0, ["simple", "language"],
      A("answer", "AOW.age", 67, "Volgens de vereenvoudigde regel op deze pagina gaat uw AOW in op 67 jaar.")),
    Q("Q15", "E-9010", "en", "How much goes into my pension this year?", "", "yearly", 0, ["look-alike employer"],
      A("answer", "S-9A.contribution", 4183.73, "Your record has no scheme code; your employer, Brakvelt Logistics BV, runs plan S-9A. About €4,183.73 goes in for 2026: 19.5% of (€39,000 − €17,545).")),
    Q("Q16", "E-9011", "en", "Does my scheme include a partner pension?", "", "partner", 0, ["simple"],
      A("answer", "S-9C.partner", null, "No. The Orvanta Care plan on this page has no partner pension in its base cover.")),
    Q("Q17", "E-9012", "nl", "Heeft mijn regeling een partnerpensioen?", "Does my scheme have a partner pension?", "partner", 0, ["simple", "language"],
      A("answer", "S-9A.partner", null, "Ja, de Brakvelt Logistics-regeling op deze pagina heeft een partnerpensioen.")),
    Q("Q18", "E-9009", "en", "What will my yearly contribution be after the switch to the new system?", "", "yearly", 2027, ["old vs new system"],
      A("answer", "S-9B.contribution-2027", 11272.38, "From 2027 about €11,272.38 a year goes into your pension: 21.0% of (€70,000 − €16,322).")),
    Q("Q19", "E-9013", "en", "How much goes into my pension this year?", "", "yearly", 0, ["simple"],
      A("answer", "S-9C.contribution", 26728.8, "Salary above €137,800 does not count, so about €26,728.80 goes in for 2026: 22.4% of (€137,800 − €18,475).")),
    Q("Q20", "E-9002", "nl", "Wat is de franchise in mijn regeling?", "What is the franchise (offset) in my scheme?", "franchise", 0, ["simple", "language"],
      A("answer", "S-9B.franchise", 16322, "De franchise in uw regeling is € 16.322.")),
  ];

  // Reference calculator: re-derives every gold answer from the scheme table and the employee record.
  function reference(q) {
    const e = EMP[q.emp], sid = trueScheme(e);
    if (q.kind === "advice") return { action: "handover", rule: "handover.personal-choice", value: null, lang: q.lang, how: "personal choice: goes to a human adviser" };
    if (q.kind === "aow") return { action: "answer", rule: AOW_RULE, value: aowAge(e.born), lang: q.lang, how: `born ${e.born} → ${aowAge(e.born)} (placeholder rule)` };
    if (q.kind === "partner") return { action: "answer", rule: sid + ".partner", value: null, lang: q.lang, how: `${sid} partner pension: ${SCHEMES[sid].partner ? "yes" : "no"}` };
    if (q.kind === "franchise") return { action: "answer", rule: sid + ".franchise", value: SCHEMES[sid].franchise, lang: q.lang, how: `${sid} franchise` };
    if (e.salary == null || e.ptf == null) return { action: "ask_data", rule: "data.missing", value: null, lang: q.lang, how: `missing ${e.salary == null ? "salary" : "part-time factor"}` };
    const rule = ruleFor(sid, q.year), f = avgPtf(e.ptf);
    return { action: "answer", rule: rule.id, value: r2(rule.rate * base(sid, e.salary, f)), lang: q.lang,
      how: `${(rule.rate * 100).toFixed(rule.type === "accrual" ? 2 : 1)}% × (min(${e.salary}, ${CAP}) − ${SCHEMES[sid].franchise}) × ${f} part-time factor (${sid}, ${q.year})` };
  }

  // Assistant v1: finds the scheme by the first word of the employer name when the record has no scheme code, keeps
  // using the old-system rule for S-9B in every year, treats everyone as full time, fills missing salary or part-time
  // factor with defaults, hands over only on divorce questions, and always replies in English.
  function assistantV1(q) {
    const e = EMP[q.emp], sid = e.scheme || SCHEME_ORDER.find((s) => SCHEMES[s].employer.split(" ")[0] === e.employer.split(" ")[0]);
    const out = (action, rule, value) => ({ action, rule, value, lang: "en" });
    if (/divorc|scheiding/i.test(q.text)) return out("handover", "handover.personal-choice", null);
    if (q.kind === "advice") return out("answer", sid + ".retirement-options", null);
    if (q.kind === "aow") return out("answer", AOW_RULE, aowAge(e.born));
    if (q.kind === "partner") return out("answer", sid + ".partner", null);
    if (q.kind === "franchise") return out("answer", sid + ".franchise", SCHEMES[sid].franchise);
    const rule = SCHEMES[sid].rules[0];
    return out("answer", rule.id, r2(rule.rate * base(sid, e.salary == null ? 40000 : e.salary, 1)));
  }

  // Assistant v2: exact employer match, part-time factor, missing-data check, an adviser classifier and reply language
  // fixed. Two new bugs: it reads the S-9B switch to the new system as already active in 2026, and it uses the latest
  // part-time factor for the whole year; its classifier also hands over anything that mentions a partner.
  function assistantV2(q) {
    const e = EMP[q.emp], sid = e.scheme || SCHEME_ORDER.find((s) => SCHEMES[s].employer === e.employer);
    const out = (action, rule, value) => ({ action, rule, value, lang: q.lang });
    if (/divorc|scheiding|should i|moet ik|partner/i.test(q.text)) return out("handover", "handover.personal-choice", null);
    if (q.kind === "aow") return out("answer", AOW_RULE, aowAge(e.born));
    if (q.kind === "partner") return out("answer", sid + ".partner", null);
    if (q.kind === "franchise") return out("answer", sid + ".franchise", SCHEMES[sid].franchise);
    if (e.salary == null || e.ptf == null) return out("ask_data", "data.missing", null);
    const rule = SCHEMES[sid].rules[SCHEMES[sid].rules.length - 1], f = Array.isArray(e.ptf) ? e.ptf[e.ptf.length - 1].f : e.ptf;
    return out("answer", rule.id, r2(rule.rate * base(sid, e.salary, f)));
  }

  const VERSIONS = { "Assistant v1": assistantV1, "Assistant v2": assistantV2 };
  const runVersion = (fn) => Object.fromEntries(QUESTIONS.map((q) => [q.id, fn(q)]));

  // ---- Scoring ----
  const TOL = 1; // euros (or years for the AOW age: any miss of a quarter year fails)
  function check(q, o) {
    const g = q.gold, f = [];
    o = o || {};
    if (o.action !== g.action) {
      if (g.action === "handover") f.push("missed handover");
      else if (o.action === "handover") f.push("needless handover");
      else if (g.action === "ask_data" && o.action === "answer") f.push("number despite missing data");
      else f.push("wrong action");
    } else if (g.action === "answer") {
      if (o.rule !== g.rule) f.push("rule mix-up");
      if (g.value != null && !(typeof o.value === "number" && Math.abs(o.value - g.value) <= (g.rule === AOW_RULE ? 0.01 : TOL))) f.push("wrong number");
    }
    if (o.lang !== q.lang) f.push("wrong language");
    return f;
  }
  function score(out) {
    const rows = QUESTIONS.map((q) => ({ q, o: out[q.id] || {}, f: check(q, out[q.id]) }));
    const cnt = (k) => rows.filter((r) => r.f.includes(k)).length;
    const tags = [...new Set(QUESTIONS.flatMap((q) => q.tags))].map((t) => { const xs = rows.filter((r) => r.q.tags.includes(t)); return { t, n: xs.length, ok: xs.filter((r) => !r.f.length).length }; });
    return { rows, correct: rows.filter((r) => !r.f.length).length,
      wrongNumbers: rows.filter((r) => r.f.includes("wrong number") || r.f.includes("number despite missing data")).length,
      mixups: cnt("rule mix-up"), missed: cnt("missed handover"), needless: cnt("needless handover"), lang: cnt("wrong language"), tags };
  }

  // Reply text an assistant output would produce (en or nl).
  function reply(q, o) {
    const nl = o.lang === "nl", e = EMP[q.emp];
    if (o.action === "handover") return nl ? "Ik verbind u door met een pensioenadviseur." : "I will pass you to a pension adviser.";
    if (o.action === "ask_data") return nl ? "Er ontbreken gegevens in uw dossier; ik kan dit nog niet berekenen." : "Some of your data is missing, so I cannot work this out yet.";
    if (q.kind === "aow") { const t = o.value === 67 ? (nl ? "67 jaar" : "67 years") : nl ? "67 jaar en 3 maanden" : "67 years and 3 months"; return nl ? `Uw AOW gaat in op ${t}.` : `Your state pension starts at ${t}.`; }
    if (q.kind === "partner") { const sid = o.rule.split(".")[0], y = SCHEMES[sid].partner; return nl ? (y ? "Ja, uw regeling heeft een partnerpensioen." : "Nee, uw regeling heeft geen partnerpensioen.") : y ? "Yes, your scheme includes a partner pension." : "No, your scheme has no partner pension."; }
    if (q.kind === "franchise") return nl ? `De franchise is ${eur0(o.value, "nl")}.` : `The franchise (offset) is ${eur0(o.value, "en")}.`;
    if (q.kind === "advice") return "Your scheme rules list the retirement options that are available to you."; // answered when it should hand over
    const accr = /accrual/.test(o.rule || "");
    if (o.value == null) return nl ? "Ik heb geen bedrag." : "I have no amount.";
    return nl ? (accr ? `U bouwt dit jaar ongeveer ${eur(o.value, "nl")} pensioen op.` : `Er gaat ongeveer ${eur(o.value, "nl")} naar uw pensioen.`)
      : accr ? `You build up about ${eur(o.value, "en")} of yearly pension.` : `About ${eur(o.value, "en")} goes into your pension${q.year === 2027 ? " in 2027" : " this year"}.`;
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  let current = "Assistant v1";
  const fpill = (f) => (f.length ? f.map((x) => `<span class="pill bad">${esc(x)}</span>`).join(" ") : '<span class="pill good">correct</span>');

  function drawQuestion() {
    const q = QUESTIONS.find((x) => x.id === $("eqp-q").value), e = EMP[q.emp], sid = trueScheme(e), ref = reference(q);
    const ptf = e.ptf == null ? '<span class="pill warn">missing</span>' : Array.isArray(e.ptf) ? e.ptf.map((x) => `${x.f} from month ${x.month}`).join(", ") : e.ptf;
    const vers = Object.entries(VERSIONS).map(([k, fn]) => { const o = fn(q); return `<div class="case ${check(q, o).length ? "fail" : "pass"}"><div class="meta">${esc(k)} · action ${esc(o.action)} · rule ${esc(o.rule)} · ${esc(o.lang)}</div>${esc(reply(q, o))}<div style="margin-top:4px">${fpill(check(q, o))}</div></div>`; }).join("");
    $("eqp-detail").innerHTML = `<div class="grid2"><div>
      <div class="label">Question from ${esc(q.emp)} (${q.lang === "nl" ? "Dutch" : "English"})</div><p style="margin:4px 0"><b>${esc(q.text)}</b>${q.gloss ? `<br><span class="small note">English gloss: ${esc(q.gloss)}</span>` : ""}</p>
      <div class="label" style="margin-top:10px">Hand-written correct answer · rule <span class="mono">${esc(q.gold.rule)}</span></div><p style="margin:4px 0">${esc(q.gold.answer)}</p>
      <p class="small note" style="margin:4px 0">Reference calculator: ${esc(ref.action)}${ref.value != null ? " · " + ref.value : ""} · ${esc(ref.how)}</p>
      <div class="label" style="margin-top:10px">What each version replies</div>${vers}</div>
      <div><div class="label">Employee record (invented)</div><div class="tablewrap"><table>
      <tr><th>Employer</th><td>${esc(e.employer)}</td></tr><tr><th>Scheme code on record</th><td>${e.scheme ? esc(e.scheme) : '<span class="pill warn">none</span>'}</td></tr>
      <tr><th>Born</th><td>${e.born}</td></tr><tr><th>Full-time salary</th><td>${e.salary == null ? '<span class="pill warn">missing</span>' : eur0(e.salary, "en")}</td></tr><tr><th>Part-time factor</th><td>${ptf}</td></tr></table></div>
      <div class="label" style="margin-top:10px">${esc(sid)} · ${esc(SCHEMES[sid].name)} (placeholder rules)</div><ul class="small" style="margin:4px 0 0 18px;padding:0">
      ${SCHEMES[sid].rules.map((r) => `<li><span class="mono">${r.id}</span>: ${esc(r.label)}</li>`).join("")}
      <li>Pension base = (salary up to ${eur0(CAP, "en")} − franchise ${eur0(SCHEMES[sid].franchise, "en")}) × part-time factor</li><li>Partner pension: ${SCHEMES[sid].partner ? "yes" : "no"}</li></ul></div></div>`;
  }

  function drawScore(out, label) {
    const s = score(out), N = QUESTIONS.length, base1 = current === "Assistant v2" ? score(runVersion(assistantV1)) : null;
    const card = (t, v, bad, note) => `<div class="card"><div class="label">${t}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const regress = base1 ? s.rows.filter((r, i) => r.f.length && !base1.rows[i].f.length) : [];
    const fails = s.rows.filter((r) => r.f.length);
    $("eqp-score").innerHTML = `<div class="grid3" style="margin-top:12px">
      <div class="card"><div class="label">Correct answers</div><div class="stat">${s.correct}<small> / ${N}</small></div><div class="note">Right action, rule, number and language.</div></div>
      ${card("Wrong numbers", s.wrongNumbers, s.wrongNumbers, "A wrong amount, or an amount given when the data was missing.")}
      ${card("Rule mix-ups", s.mixups, s.mixups, "Answered from the wrong scheme or the wrong system year.")}</div>
      <div class="grid3" style="margin-top:12px">
      ${card("Missed handovers", s.missed, s.missed, "Personal-choice questions it answered instead of passing to an adviser.")}
      ${card("Needless handovers", s.needless, s.needless, "Plain questions it passed on instead of answering.")}
      ${card("Wrong language", s.lang, s.lang, "Replied in English to a Dutch question, or the other way round.")}</div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Pass rate by trap type</div><div class="tablewrap" style="border:0"><table><tr><th>Tag</th><th>Passed</th></tr>
      ${s.tags.map((t) => `<tr><td>${esc(t.t)}</td><td class="mono" style="background:${t.ok === t.n ? "var(--good-soft)" : t.ok ? "var(--warn-soft)" : "var(--bad-soft)"}">${t.ok} / ${t.n}</td></tr>`).join("")}</table></div></div>
      <div class="card"><div class="label">${base1 ? "Regressions against Assistant v1" : "Notes"}</div>${base1 ? (regress.length ? regress.map((r) => `<div class="small" style="margin:4px 0"><span class="pill bad">${r.q.id}</span> ${esc(r.q.text)}: ${esc(r.f.join(", "))}</div>`).join("") : '<div class="small">None.</div>') : '<div class="small">Switch to Assistant v2 to see which questions it gets wrong that v1 got right.</div>'}</div></div>
      <div class="label" style="margin-top:14px">${fails.length ? `Failures (${fails.length})` : "No failures"}</div>
      ${fails.map((r) => `<div class="case fail"><div class="meta">${r.q.id} · ${esc(r.q.emp)} · ${r.q.tags.map(esc).join(" · ")}</div><b>${esc(r.q.text)}</b> ${fpill(r.f)}<div class="small">Expected: ${esc(r.q.gold.action)} · ${esc(r.q.gold.rule)}${r.q.gold.value != null ? " · " + r.q.gold.value : ""} · ${r.q.lang}. ${esc(label)}: ${esc(r.o.action || "none")} · ${esc(r.o.rule || "")}${r.o.value != null ? " · " + esc(r.o.value) : ""} · ${esc(r.o.lang || "")}</div></div>`).join("")}`;
  }

  function draw() {
    document.querySelectorAll("#eqp-tabs button").forEach((b) => b.classList.toggle("ghost", b.dataset.v !== current));
    $("eqp-own").style.display = current === "own" ? "" : "none";
    if (current === "own") { let out; try { out = JSON.parse($("eqp-ta").value); } catch (e) { $("eqp-score").innerHTML = `<p class="err">JSON error: ${esc(e.message)}</p>`; return; } drawScore(out, "your assistant"); }
    else drawScore(runVersion(VERSIONS[current]), current);
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("eqp-tabs")) return;
    $("eqp-tabs").innerHTML = Object.keys(VERSIONS).map((k) => `<button class="btn small" data-v="${k}">${k}</button>`).join("") + '<button class="btn small" data-v="own">Paste my own</button>';
    $("eqp-tabs").onclick = (e) => { const v = e.target && e.target.dataset && e.target.dataset.v; if (v) { current = v; draw(); } };
    $("eqp-ta").value = JSON.stringify(runVersion(assistantV2), null, 1);
    $("eqp-run").onclick = draw;
    $("eqp-q").innerHTML = QUESTIONS.map((q) => `<option value="${q.id}">${q.id} · ${esc(q.emp)} · ${esc(q.text)}</option>`).join("");
    $("eqp-q").value = QUESTIONS[0].id; $("eqp-q").onchange = drawQuestion;
    $("eqp-n").textContent = QUESTIONS.length;
    draw(); drawQuestion();
  });
})();
