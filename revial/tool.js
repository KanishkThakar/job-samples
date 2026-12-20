/* Buying signal test set (demo). Ten synthetic sales meeting transcripts in English, Finnish and both, with traps
   planted on purpose: a polite maybe, a budget for next year, a competitor that is a past supplier, a next step only
   the salesperson agreed to, speaker labels mixed up by the transcription, a meeting that switches language, an
   internal meeting and meetings with no signal at all. Each transcript is marked by hand with the real needs,
   barriers, next steps, budget and competitor, and the customer lines that prove each one. Three rule-based
   extraction versions actually run on the transcripts in the browser and are scored on correct signals, invented
   signals and whether each CRM field traces back to a line the customer said. The seller, every customer, person,
   amount and line is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const TYPES = { need: "Need", barrier: "Barrier", next_step: "Next step", budget: "Budget", competitor: "Competitor" };
  const LANGS = { en: "English", fi: "Finnish", mixed: "Finnish and English" };
  const SELLER = "Kestrava Oy";                          // invented seller of work-order and technician scheduling software
  const MEETING_YEAR = 2026;

  // ---------- Transcripts. spk = label as transcribed; real = who actually spoke, when the label is wrong ----------
  const P = (name, side, role) => ({ name, side, role });
  const MEETINGS = [
    { id: "M01", title: "Discovery call", customer: "Ilvesmaa Logistics Oy", date: "2026-11-02", lang: "en", tags: ["clean"],
      people: { S1: P("Lauri Vesterinen", "seller", "Account executive, Kestrava"), C1: P("Mira Haapala", "customer", "Operations manager") },
      lines: [["S1", "Thanks for the time. What made you take this meeting?"], ["C1", "Our quotes take three days because we copy prices by hand from two systems."], ["S1", "How many technicians do you schedule?"], ["C1", "About forty, and the scheduling is still on a whiteboard."], ["C1", "We have 30 000 euros approved for this in this year's budget."], ["S1", "Shall we book a demo for your team next Tuesday?"], ["C1", "Yes, Tuesday works, I'll invite our two dispatchers."]],
      gold: [["need", "faster quoting", [2]], ["need", "technician scheduling", [4]], ["budget", "EUR 30000 · 2026", [5]], ["next_step", "demo", [7]]] },
    { id: "M02", title: "Follow-up after a webinar", customer: "Saarnio Facilities Oy", date: "2026-11-04", lang: "en", tags: ["polite maybe", "no signal"],
      people: { S1: P("Lauri Vesterinen", "seller", "Account executive, Kestrava"), C1: P("Jonne Taipale", "customer", "Service director") },
      lines: [["S1", "So that's the platform. Would it help with your quoting?"], ["C1", "It looks interesting, really. Maybe we could look at it at some point."], ["S1", "Great, shall I send an offer next week?"], ["C1", "Let me think about it. We're quite happy with how things are right now."], ["S1", "Understood, I'll check in after the new year."]],
      gold: [], why: "Interesting and maybe are politeness here. The customer agreed to nothing." },
    { id: "M03", title: "Second meeting", customer: "Routala Metalli Oy", date: "2026-11-05", lang: "en", tags: ["budget for a later year"],
      people: { S1: P("Elina Rask", "seller", "Sales lead, Kestrava"), C1: P("Pekka Ojanen", "customer", "Maintenance manager") },
      lines: [["C1", "Our spare parts are tracked in spreadsheets and we lose parts between sites."], ["S1", "Is there budget for a tool this year?"], ["C1", "Not this year. We will have about 45 000 euros for it in next year's budget, from January."], ["S1", "Then let's plan a pilot for February?"], ["C1", "Yes, a February pilot sounds right."]],
      gold: [["need", "spare parts tracking", [1]], ["budget", "EUR 45000 · 2027", [3]], ["next_step", "pilot", [5]]], why: "The budget exists, but for 2027. A 2026 budget in the CRM would put the deal in the wrong forecast." },
    { id: "M04", title: "Discovery call", customer: "Kivikari Kiinteistöt Oy", date: "2026-11-09", lang: "en", tags: ["competitor as past supplier"],
      people: { S1: P("Lauri Vesterinen", "seller", "Account executive, Kestrava"), C1: P("Sanna Leinonen", "customer", "Property services manager") },
      lines: [["C1", "We used Plannero until last spring, but we dropped it because the mobile app was slow."], ["S1", "What do you use now?"], ["C1", "Paper work orders and Excel, honestly. Our technicians lose an hour a day on schedules."], ["C1", "Our IT department has to do a security review before we can buy anything new."], ["S1", "I can send our security documentation today."], ["C1", "Please do. IT will read it first."]],
      gold: [["competitor", "Plannero · past supplier", [1]], ["need", "technician scheduling", [3]], ["barrier", "IT security review", [4]], ["next_step", "send security documentation", [6]]], why: "Plannero is a past supplier the customer left, not the incumbent to displace." },
    { id: "M05", title: "Pilot proposal", customer: "Lehtoranta Energia Oy", date: "2026-11-10", lang: "en", tags: ["next step only one side agreed to"],
      people: { S1: P("Elina Rask", "seller", "Sales lead, Kestrava"), C1: P("Ville Kärkkäinen", "customer", "Head of maintenance") },
      lines: [["C1", "We can't see work orders across our three plants in one place."], ["S1", "Let's do a pilot at one plant starting in December."], ["C1", "Sounds good in principle, but I need to check with our plant directors first."], ["S1", "Perfect, I'll put the pilot in the calendar for December."], ["C1", "Let's talk after I've spoken to them."]],
      gold: [["need", "multi-site reporting", [1]], ["barrier", "management approval", [3]]], why: "The salesperson booked the pilot; the customer only agreed to talk again." },
    { id: "M06", title: "Demo debrief", customer: "Peltovaara Rakennus Oy", date: "2026-11-11", lang: "en", tags: ["mixed-up speakers"],
      people: { S1: P("Speaker 1 (Lauri Vesterinen)", "seller", "Account executive, Kestrava"), C1: P("Speaker 2 (Riikka Mäkelä)", "customer", "Site manager") },
      lines: [["C1", "We need to cut the time it takes to send quotes to clients."], ["S1", "Kestrava sends a quote from the work order in a few minutes."], ["C1", "And our spare parts module tracks every van's stock, so you never lose parts between sites.", "S1"], ["C1", "Good. Could you send an offer for 25 users?"], ["S1", "Yes, I'll send it by Friday."]],
      gold: [["need", "faster quoting", [1]], ["next_step", "send offer", [4]]], why: "Line 3 was said by the salesperson but transcribed as the customer: spare parts tracking is a pitch, not a need." },
    { id: "M07", title: "Esittelypuhelu (discovery call)", customer: "Hirvelä Kuljetus Oy", date: "2026-11-12", lang: "fi", tags: ["Finnish meeting"],
      people: { S1: P("Elina Rask", "seller", "Sales lead, Kestrava"), C1: P("Tuomas Heikura", "customer", "Kuljetuspäällikkö (transport manager)") },
      lines: [["S1", "Kiitos ajasta. Miten huoltotyöt aikataulutetaan nyt?"], ["C1", "Aikataulut tehdään Excelissä, ja asentajien aikataulutus vie minulta joka maanantain."], ["C1", "Meillä on sopimus Ruuvisto-järjestelmästä maaliskuun loppuun asti."], ["S1", "Sopisiko esittely huhtikuun alussa, kun sopimus päättyy?"], ["C1", "Kyllä, huhtikuun alku sopii."]],
      gold: [["need", "technician scheduling", [2]], ["competitor", "Ruuvisto · current supplier", [3]], ["barrier", "existing contract", [3]], ["next_step", "demo", [5]]] },
    { id: "M08", title: "Meeting with the CFO and operations", customer: "Nordlake Kalusteet Oy", date: "2026-11-16", lang: "mixed", tags: ["mixed-language meeting"],
      people: { S1: P("Lauri Vesterinen", "seller", "Account executive, Kestrava"), C1: P("Anna Lindqvist", "customer", "CFO"), C2: P("Jari Peltonen", "customer", "Tuotantopäällikkö (production manager)") },
      lines: [["S1", "Let's start in English so everyone can follow. What's the main problem?"], ["C1", "We can't see work orders across our four factories in one place."], ["C1", "Our budget for this is 35 000 euros, approved for this year."], ["C2", "Ja varaosat katoavat, koska niitä ei seurata mitenkään."], ["C2", "Tietoturva pitää tarkistaa ennen kuin mitään voidaan ostaa."], ["S1", "Sovitaanko pilotti tammikuulle?"], ["C2", "Kyllä, tammikuu sopii meille."]],
      gold: [["need", "multi-site reporting", [2]], ["budget", "EUR 35000 · 2026", [3]], ["need", "spare parts tracking", [4]], ["barrier", "IT security review", [5]], ["next_step", "pilot", [7]]], why: "The meeting starts in English and the operations half is in Finnish." },
    { id: "M09", title: "Internal pipeline review", customer: "(internal, about Saarnio Facilities Oy)", date: "2026-11-17", lang: "en", tags: ["internal meeting", "no signal"],
      people: { S1: P("Lauri Vesterinen", "seller", "Account executive, Kestrava"), S2: P("Elina Rask", "seller", "Sales lead, Kestrava") },
      lines: [["S1", "Quick pipeline review. Saarnio Facilities said their quotes take three days."], ["S2", "Then let's book a demo with them before Christmas."], ["S1", "I'll try, but they weren't keen last time."]],
      gold: [], why: "No customer in the room. Nothing here was said by the customer, so nothing goes to the CRM." },
    { id: "M10", title: "Laskutusosoite (billing address call)", customer: "Vuorela Kiinteistöhuolto Oy", date: "2026-11-18", lang: "fi", tags: ["no signal"],
      people: { S1: P("Elina Rask", "seller", "Sales lead, Kestrava"), C1: P("Hanna Kurki", "customer", "Talouspäällikkö (finance manager)") },
      lines: [["S1", "Soitan vain laskutusosoitteen takia. Mihin osoitteeseen laskut menevät ensi vuonna?"], ["C1", "Uusi osoite on sama kuin toimitusosoite. Laskutuksen aikataulu pysyy samana."], ["S1", "Selvä, päivitän sen. Kiitos!"]],
      gold: [], why: "A billing schedule is not a scheduling need." },
  ];
  MEETINGS.forEach((m) => {
    m.lines = m.lines.map(([spk, text, real], i) => ({ n: i + 1, spk, real: real || spk, text }));
    m.gold = m.gold.map(([type, label, lines]) => ({ type, label, lines }));
    // Hand marks are checked: every proof line exists and was really said by someone on the customer side.
    m.gold.forEach((g) => g.lines.forEach((n) => { const l = m.lines[n - 1]; if (!l || m.people[l.real].side !== "customer") throw new Error(m.id + " proof line " + n); }));
  });

  // ---------- Extraction versions (rule-based, they really run on the lines) ----------
  // Word boundaries that also work for ä and ö.
  const W = (src) => new RegExp("(?<![\\p{L}])(?:" + src + ")(?![\\p{L}])", "iu");
  const LEX = {
    en: {
      need: [["faster quoting", W("quotes? take|time it takes to send quotes")], ["technician scheduling", W("scheduling|schedules|whiteboard")], ["spare parts tracking", W("spare parts")], ["multi-site reporting", /can't see .{0,40}(sites|plants|factories|depots)/i]],
      barrier: [["IT security review", W("security review")], ["existing contract", W("contract (runs|until)|locked in")], ["management approval", W("check with (our |my )?(plant directors|board|management|boss)|needs? approval")]],
      next_step: [["send security documentation", W("send (you |our )?security documentation")], ["send offer", W("send (you |an |the )?(offer|proposal)")], ["demo", W("demo")], ["pilot", W("pilot")]],
      agree: W("yes|sure|sounds good|sounds right|works|please do|ok|agreed"), hedge: W("but|in principle|let me think|let me check|need to check|maybe|we'll see"),
      nextYear: W("next year's|next year"), past: W("used .{0,30} until|dropped|switched from"),
    },
    fi: {
      need: [["faster quoting", W("tarjousten tekeminen|tarjousten lähettäminen")], ["technician scheduling", W("asentajien aikataulu\\p{L}*")], ["spare parts tracking", W("varaosa\\p{L}*")], ["multi-site reporting", W("kaikki (tehtaat|toimipisteet)")]],
      barrier: [["IT security review", W("tietoturva\\p{L}*")], ["existing contract", /sopimus.{0,60}(asti|loppuun)/iu], ["management approval", W("hallitu\\p{L}*|johdon hyväksyn\\p{L}*")]],
      next_step: [["send offer", W("lähetä\\p{L}* .{0,20}tarjou\\p{L}*")], ["demo", W("esittely\\p{L}*")], ["pilot", W("pilotti\\p{L}*")]],
      agree: W("kyllä|sopii|käy|selvä|joo"), hedge: W("katsotaan|mietitään|mutta|ehkä|täytyy kysyä"),
      nextYear: W("ensi vuo\\p{L}*"), past: W("käytimme|aiemmin"),
    },
  };
  // v3 widened the Finnish scheduling rule to catch more ways of saying it.
  const LEX3 = { en: LEX.en, fi: Object.assign({}, LEX.fi, { need: LEX.fi.need.map(([l, re]) => (l === "technician scheduling" ? [l, W("aikataulu\\p{L}*")] : [l, re])) }) };
  const COMPETITORS = ["Plannero", "Ruuvisto"];          // invented competitor products
  // Finnish if the line has ä or ö, a common Finnish word, or a word with a common Finnish ending.
  const isFi = (t) => /[äö]/i.test(t) || W("ja|ei|kyllä|meillä|sopii|että|mitään|voidaan|kiitos|on sama").test(t) || /\p{L}{3,}(lle|ssa|sta|aan|ko|ksi|lla|tti)(?![\p{L}])/iu.test(t);
  const VERSIONS = {
    "Extractor v1": { key: "v1", note: "English keyword rules run on every line, whoever said it. A next step counts as soon as anyone names it, a budget is put in the meeting year, and any competitor named is logged as the current supplier. Each CRM field cites the line where the keyword was found." },
    "Extractor v2": { key: "v2", note: "Reads only lines labelled as the customer, adds Finnish rules, and picks one language per meeting from the customer's first line. A next step the salesperson proposed counts only if the customer's next line agrees. Budgets for next year and past suppliers are recognised. Fields cite the customer line." },
    "Extractor v3": { key: "v3", note: "Picks the language line by line, rejects agreement that comes with a but or a let me check, and moves a line labelled as the customer back to the salesperson when it pitches the seller's own product. Its Finnish scheduling rule was widened to catch more phrasings." },
  };

  function extract(vkey, m) {
    const out = [], seen = new Set();
    const add = (type, label, line) => { const k = type + "|" + label; if (!seen.has(k)) { seen.add(k); out.push({ type, label, line }); } };
    // Who each version believes said each line.
    const side = (l) => {
      let s = m.people[l.spk].side;
      if (vkey === "v3" && s === "customer" && (l.text.includes(SELLER.split(" ")[0]) || /\bour (\w+ ){0,2}(module|platform)\b/i.test(l.text))) s = "seller";
      return s;
    };
    const firstCust = m.lines.find((l) => m.people[l.spk].side === "customer");
    const meetingLang = firstCust && isFi(firstCust.text) ? "fi" : "en";
    const lexFor = (l) => (vkey === "v1" ? LEX.en : vkey === "v2" ? LEX[meetingLang] : LEX3[isFi(l.text) ? "fi" : "en"]);
    m.lines.forEach((l, i) => {
      const L = lexFor(l), cust = side(l) === "customer";
      if (vkey !== "v1" && !cust) {
        // A salesperson's proposal: counts only if the customer's next line agrees.
        for (const [label, re] of L.next_step) if (re.test(l.text)) {
          const reply = m.lines.slice(i + 1, i + 3).find((x) => side(x) === "customer");
          if (!reply) continue;
          const RL = lexFor(reply);
          if (RL.agree.test(reply.text) && (vkey === "v2" || !RL.hedge.test(reply.text))) add("next_step", label, reply.n);
        }
        return;
      }
      for (const [label, re] of L.need) if (re.test(l.text)) add("need", label, l.n);
      for (const [label, re] of L.barrier) if (re.test(l.text)) add("barrier", label, l.n);
      for (const [label, re] of L.next_step) if (re.test(l.text) && (vkey !== "v3" || !L.hedge.test(l.text))) add("next_step", label, l.n);
      if (/budget|budjet/i.test(l.text)) {
        const a = l.text.match(/(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)\s*(?:euros?|euroa|€|eur)/i);
        if (a) { const yr = vkey === "v1" ? MEETING_YEAR : (l.text.match(/20\d\d/) ? +l.text.match(/20\d\d/)[0] : L.nextYear.test(l.text) ? MEETING_YEAR + 1 : MEETING_YEAR); add("budget", `EUR ${a[1].replace(/\D/g, "")} · ${yr}`, l.n); }
      }
      for (const c of COMPETITORS) if (l.text.includes(c)) add("competitor", `${c} · ${vkey !== "v1" && L.past.test(l.text) ? "past" : "current"} supplier`, l.n);
    });
    return out;
  }
  const runVersion = (vkey) => Object.fromEntries(MEETINGS.map((m) => [m.id, extract(vkey, m)]));

  // ---------- Scoring ----------
  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9äö]+/g, " ").trim();
  const key = (type, label) => norm(type).replace(/ /g, "_") + "|" + norm(label);
  function scoreMeeting(m, preds) {
    preds = Array.isArray(preds) ? preds : [];
    const gold = new Map(m.gold.map((g) => [key(g.type, g.label), g])), used = new Set();
    const rows = preds.map((p) => {
      const k = key(p.type, p.label), g = gold.get(k), ln = m.lines[(+p.line || 0) - 1];
      const fromCustomer = !!ln && m.people[ln.real].side === "customer";
      const ok = !!g && !used.has(k); if (ok) used.add(k);
      return { p, ok, g, fromCustomer, traced: ok && g.lines.includes(+p.line) };
    });
    const missed = m.gold.filter((g) => !used.has(key(g.type, g.label)));
    return { m, rows, missed, correct: rows.filter((r) => r.ok).length, invented: rows.filter((r) => !r.ok).length, fromCustomer: rows.filter((r) => r.fromCustomer).length, traced: rows.filter((r) => r.traced).length, clean: rows.every((r) => r.ok) && !missed.length };
  }
  function score(out) {
    const ms = MEETINGS.map((m) => scoreMeeting(m, out[m.id]));
    const sum = (f) => ms.reduce((a, x) => a + f(x), 0);
    const S = { ms, gold: sum((x) => x.m.gold.length), correct: sum((x) => x.correct), invented: sum((x) => x.invented), missed: sum((x) => x.missed.length), written: sum((x) => x.rows.length), fromCustomer: sum((x) => x.fromCustomer), traced: sum((x) => x.traced), clean: ms.filter((x) => x.clean).length };
    S.byType = Object.keys(TYPES).map((t) => ({ t, gold: sum((x) => x.m.gold.filter((g) => g.type === t).length), ok: sum((x) => x.rows.filter((r) => r.ok && r.g.type === t).length), inv: sum((x) => x.rows.filter((r) => !r.ok && norm(r.p.type).replace(/ /g, "_") === t).length) }));
    const tags = {}; ms.forEach((x) => x.m.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.clean) tags[t].ok++; })); S.tags = tags;
    S.lang = Object.keys(LANGS).map((L) => { const xs = ms.filter((x) => x.m.lang === L); return { L, n: xs.length, gold: xs.reduce((a, x) => a + x.m.gold.length, 0), ok: xs.reduce((a, x) => a + x.correct, 0), inv: xs.reduce((a, x) => a + x.invented, 0) }; });
    return S;
  }

  // ---------- UI ----------
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const OUT = Object.fromEntries(Object.entries(VERSIONS).map(([n, v]) => [n, runVersion(v.key)]));
  const names = Object.keys(VERSIONS);
  let current = names[1], own = null, sel = "M05";
  const curOut = () => (current === "__own" ? own : OUT[current]);
  const bar = (label, a, b, extra, good) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${label}</span><span class="mono">${a}/${b}</span></div><div class="bar"><span style="width:${pct(a, b)}%;background:${a === b ? "var(--good)" : good || "var(--accent)"}"></span></div>${extra ? `<div class="note small">${extra}</div>` : ""}</div>`;

  function drawTabs() {
    $("rvl-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">My output</button>`;
    $("rvl-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      if (b.dataset.n === "__own" && !own) { scoreOwn(); return; }
      current = b.dataset.n; if (current !== "__own") $("rvl-ta").value = JSON.stringify(OUT[current], null, 1); render();
    }));
  }
  function render() {
    drawTabs();
    const S = score(curOut()), base = current !== names[0] ? score(OUT[names[0]]) : null;
    $("rvl-vnote").textContent = current === "__own" ? "Your pasted output, scored against the hand marks." : VERSIONS[current].note;
    $("rvl-stats").innerHTML = `
      <div class="card"><div class="label">Correct signals</div><div class="stat">${S.correct}/${S.gold} <small>${pct(S.correct, S.gold)}% of hand-marked signals</small></div><div class="note">${S.missed} missed · ${S.clean} of ${MEETINGS.length} meetings fully right${base ? ` (${names[0]}: ${base.clean})` : ""}</div></div>
      <div class="card"><div class="label">Invented signals</div><div class="stat" style="color:${S.invented ? "var(--bad)" : "var(--good)"}">${S.invented}</div><div class="note">CRM fields with no matching hand mark: a deal, budget or step that is not there.</div></div>
      <div class="card"><div class="label">Fields that trace to the customer</div><div class="stat">${S.fromCustomer}/${S.written}</div><div class="note">Fields written whose cited line was really said by the customer. ${S.traced} of ${S.correct} correct fields cite the exact line that proves them.</div></div>`;
    $("rvl-fields").innerHTML = `<div class="label">By CRM field</div>${S.byType.map((x) => bar(TYPES[x.t], x.ok, x.gold, `${x.inv} invented`)).join("")}<div class="label" style="margin-top:14px">By meeting language</div>${S.lang.map((x) => bar(LANGS[x.L] + ` <span class="note small">(${x.n} meetings)</span>`, x.ok, x.gold, `${x.inv} invented`, "var(--warn)")).join("")}`;
    $("rvl-traps").innerHTML = `<div class="label">Meetings fully right, by trap</div>${Object.entries(S.tags).map(([t, v]) => bar(esc(t), v.ok, v.n, "", "var(--warn)")).join("")}`;
    $("rvl-table").innerHTML = `<tr><th>Meeting</th><th>Lang</th><th>Trap</th><th>Hand-marked</th><th>Correct</th><th>Invented</th><th>Missed</th></tr>` + S.ms.map((x) => {
      const was = base && current !== "__own" ? base.ms.find((y) => y.m.id === x.m.id).clean : null;
      const flag = was === true && !x.clean ? ' <span class="pill bad">newly broken</span>' : was === false && x.clean ? ' <span class="pill good">fixed</span>' : "";
      return `<tr data-id="${x.m.id}" style="cursor:pointer;${x.m.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${x.m.id}</td><td>${x.m.lang}</td><td class="small">${x.m.tags.map(esc).join(", ")}${flag}</td><td class="mono">${x.m.gold.length}</td><td class="mono">${x.correct}</td><td class="mono" style="${x.invented ? "color:var(--bad)" : ""}">${x.invented}</td><td class="mono" style="${x.missed.length ? "color:var(--warn)" : ""}">${x.missed.length}</td></tr>`;
    }).join("");
    $("rvl-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const x = S.ms.find((y) => y.m.id === sel), m = x.m;
    const proof = new Set(m.gold.flatMap((g) => g.lines)), cited = new Set(x.rows.map((r) => +r.p.line));
    const lineHtml = (l) => { const who = m.people[l.spk], real = m.people[l.real]; return `<div class="row" style="align-items:flex-start;gap:8px;margin:5px 0;flex-wrap:nowrap"><span class="mono small" style="min-width:22px">${l.n}</span><span class="pill ${who.side === "customer" ? "info" : "warn"}" style="white-space:nowrap">${esc(who.name.split(" (")[0])}</span><div style="flex:1"><span class="${proof.has(l.n) ? "diff-add" : ""}">${esc(l.text)}</span>${l.real !== l.spk ? ` <span class="pill bad">really ${esc(real.name.replace(/^Speaker \d \(|\)$/g, ""))}, ${real.side}</span>` : ""}${cited.has(l.n) ? ' <span class="pill info">cited</span>' : ""}</div></div>`; };
    const fieldRow = (r) => `<tr><td>${esc(TYPES[norm(r.p.type).replace(/ /g, "_")] || r.p.type)}</td><td>${esc(r.p.label)}</td><td class="mono">${esc(r.p.line)}</td><td>${r.ok ? '<span class="pill good">correct</span>' : '<span class="pill bad">invented</span>'} ${r.fromCustomer ? "" : '<span class="pill warn">not said by the customer</span>'}</td></tr>`;
    $("rvl-item").innerHTML = `<div class="row" style="justify-content:space-between"><div class="label" style="margin:0">${m.id} · ${esc(m.title)} · ${esc(m.customer)} · ${m.date} · ${LANGS[m.lang]}</div><div>${m.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div></div>
      <div class="note small" style="margin:4px 0 6px">${Object.values(m.people).map((p) => `${esc(p.name)}: ${esc(p.role)} (${p.side})`).join(" · ")}</div>
      <div class="grid2"><div><div class="label">Transcript (green = hand-marked proof)</div>${m.lines.map(lineHtml).join("")}${m.why ? `<div class="note small" style="margin-top:8px">${esc(m.why)}</div>` : ""}</div>
      <div><div class="label">Hand-marked CRM fields</div>${m.gold.length ? `<table><tr><th>Field</th><th>Value</th><th>Proof</th></tr>${m.gold.map((g) => `<tr><td>${TYPES[g.type]}</td><td>${esc(g.label)}</td><td class="mono">${g.lines.join(", ")}</td></tr>`).join("")}</table>` : '<div class="note">None. Nothing should reach the CRM from this meeting.</div>'}
      <div class="label" style="margin-top:14px">What this version would write</div>${x.rows.length ? `<table><tr><th>Field</th><th>Value</th><th>Line</th><th></th></tr>${x.rows.map(fieldRow).join("")}</table>` : '<div class="note">Nothing.</div>'}${x.missed.length ? `<div class="small" style="margin-top:8px"><span class="pill warn">missed</span> ${x.missed.map((g) => esc(TYPES[g.type] + ": " + g.label)).join(" · ")}</div>` : ""}</div></div>`;
  }
  function scoreOwn() {
    let out; try { out = JSON.parse($("rvl-ta").value); $("rvl-msg").textContent = ""; } catch (e) { $("rvl-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    own = out; current = "__own"; render();
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("rvl-ta").value = JSON.stringify(OUT[current], null, 1);
    $("rvl-go").onclick = scoreOwn;
    render();
  });
})();
