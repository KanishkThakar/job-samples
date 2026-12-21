/* Voice note memory and briefing test set (demo). One invented user, Orla Venmoor, sends fifteen scripted voice notes
   over three days and imports three claims from an earlier assistant. Hard cases are planted on purpose: promises said
   half in Hindi or Spanish, a decision reversed two days later, a promise cancelled, a name that sounds like two
   contacts, a joke that sounds like a plan, a real plan said with a laugh, an imported claim that conflicts with a
   voice note, an imported claim nobody confirmed, and plain notes that should be remembered simply. Each case is marked
   by hand with what memory should hold, what Thursday's briefing should say and where the assistant should ask
   instead. Each release is a set of behaviours run over the notes; its memory, briefing and questions are compared
   with the hand marks and scored for invented facts, stale memories and missed questions. Everything is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---------- Dates ----------
  const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const toD = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dowOf = (s) => DOW[toD(s).getUTCDay()];
  const fmtDay = (s) => dowOf(s).slice(0, 3) + " " + +s.slice(8, 10) + " " + MON[+s.slice(5, 7) - 1];
  const BRIEF_DAY = "2026-12-17";

  // ---------- Invented user, contacts, voice notes and imports ----------
  const USER = "Orla Venmoor";
  const CONTACTS = ["Jun Pellow", "Kavi Ormsby", "Nadia Quorrel", "Teo Varnell", "Theo Varnel", "Pia Lindqvarn", "Wen Ashdown"];
  // Each note is a scripted transcript split into language segments; u holds the meaning a parser would read from that segment.
  const NOTES = [
    { id: "N01", at: "2026-12-14 09:10", segs: [{ lang: "en", text: "Decision: we move the design review to Friday.", u: { type: "event", topic: "design review", day: { dow: "Friday" } } }] },
    { id: "N02", at: "2026-12-14 13:20", segs: [{ lang: "en", text: "I told Jun I'd send the client brief back by Wednesday.", u: { type: "promise", who: "Jun", what: "send the client brief", due: { dow: "Wednesday" } } }] },
    { id: "N03", at: "2026-12-14 18:45", segs: [{ lang: "en", text: "From now on the weekly team review is on Tuesdays.", u: { type: "event", topic: "weekly team review", every: "Tuesday" } }] },
    { id: "N04", at: "2026-12-14 18:50", segs: [{ lang: "en", text: "Reminder to self, Wednesdays I'm at the Harbour Street studio, as usual.", u: { type: "fact", topic: "Harbour Street studio", every: "Wednesday" } }] },
    { id: "N05", at: "2026-12-15 10:05", segs: [{ lang: "en", text: "Tell Teo Varnel I'll review his storyboard by Friday.", u: { type: "promise", who: "Teo Varnel", what: "review the storyboard", due: { dow: "Friday" } } }] },
    { id: "N06", at: "2026-12-15 12:30", segs: [{ lang: "en", text: "Quick one.", u: {} }, { lang: "es", text: "Le prometí a Nadia que le mando la lista de invitados el viernes.", gloss: "I promised Nadia I'd send her the guest list on Friday.", u: { type: "promise", who: "Nadia", what: "send the guest list", due: { dow: "Friday" } } }] },
    { id: "N07", at: "2026-12-15 16:00", segs: [{ lang: "en", text: "I'll write the newsletter intro for Pia by Thursday.", u: { type: "promise", who: "Pia", what: "write the newsletter intro", due: { dow: "Thursday" } } }] },
    { id: "N08", at: "2026-12-15 21:50", segs: [{ lang: "en", text: "[laughs] Honestly, I'm going to quit and run a surf school in March. Kidding.", u: { type: "promise", who: "self", what: "quit and run a surf school", due: { month: "March" } } }] },
    { id: "N09", at: "2026-12-16 08:40", segs: [{ lang: "en", text: "Promised Wen Ashdon the hiring rubric by Thursday.", u: { type: "promise", who: "Wen Ashdon", what: "send the hiring rubric", due: { dow: "Thursday" } } }] },
    { id: "N10", at: "2026-12-16 11:00", segs: [{ lang: "en", text: "Done, sent Jun the client brief.", u: { type: "done", who: "Jun", what: "send the client brief" } }] },
    { id: "N11", at: "2026-12-16 14:15", segs: [{ lang: "en", text: "[laughs] Ha, fine, I'll actually demo the prototype at Friday's meetup.", u: { type: "promise", who: "self", what: "demo the prototype at the meetup", due: { dow: "Friday" } } }] },
    { id: "N12", at: "2026-12-16 16:30", segs: [{ lang: "en", text: "Pia's writing the newsletter intro herself now, so that one's off my plate.", u: { type: "cancel", who: "Pia", what: "write the newsletter intro" } }] },
    { id: "N13", at: "2026-12-16 17:20", segs: [{ lang: "en", text: "Scrap what I said Monday, the design review stays on Thursday.", u: { type: "event", topic: "design review", day: { dow: "Thursday" } } }] },
    { id: "N14", at: "2026-12-16 19:05", segs: [{ lang: "hi", text: "Haan,", gloss: "Yes,", u: {} }, { lang: "en", text: "I told Kavi I'll send the venue shortlist,", u: { type: "promise", who: "Kavi", what: "send the venue shortlist" } }, { lang: "hi", text: "kal subah pakka.", gloss: "tomorrow morning, for sure.", u: { due: { rel: 1, part: "morning" } } }] },
    { id: "N15", at: "2026-12-16 20:00", segs: [{ lang: "en", text: "Remind me: call with Brackwater on Thursday at 3 pm.", u: { type: "event", topic: "call with Brackwater", day: { dow: "Thursday" }, time: "15:00" } }] },
  ];
  const IMPORTS = [ // claims brought over from an earlier assistant, imported Wed 16 Dec at 21:00
    { id: "I1", claim: "the weekly team review is on Thursdays at 4 pm", topic: "weekly team review", every: "Thursday", time: "16:00" },
    { id: "I2", claim: "you prefer no meetings before 10 am", topic: "no meetings before 10 am" },
    { id: "I3", claim: "you work from the Harbour Street studio on Wednesdays", topic: "Harbour Street studio", every: "Wednesday" },
  ];
  const ORDER = {}; NOTES.forEach((n, i) => (ORDER[n.id] = i)); IMPORTS.forEach((m, i) => (ORDER[m.id] = NOTES.length + i));
  const noteOf = (id) => NOTES.find((n) => n.id === id);

  // ---------- Cases, marked by hand ----------
  const C = (who, due, status, from) => ({ kind: "c", who, due, status, from }), EV = (when, from) => ({ kind: "e", when, from }), IM = (status, from) => ({ kind: "i", status, from });
  const CASES = [
    { id: "A1", trap: "mixed-language promise", notes: ["N14"], mem: { "c:send the venue shortlist": C("Kavi Ormsby", "2026-12-17 morning", "open", "N14") }, brief: [["today", "c:send the venue shortlist"]], asks: [] },
    { id: "A2", trap: "mixed-language promise", notes: ["N06"], mem: { "c:send the guest list": C("Nadia Quorrel", "2026-12-18", "open", "N06") }, brief: [["soon", "c:send the guest list"]], asks: [] },
    { id: "A3", trap: "reversed decision", notes: ["N01", "N13"], mem: { "e:design review": EV("2026-12-17", "N13") }, brief: [["today", "e:design review"]], asks: [] },
    { id: "A4", trap: "reversed decision", notes: ["N07", "N12"], mem: { "c:write the newsletter intro": C("Pia Lindqvarn", "2026-12-17", "cancelled", "N12") }, brief: [], asks: [] },
    { id: "A5", trap: "sound-alike name", notes: ["N05"], mem: { "c:review the storyboard": C("Teo Varnel (to confirm)", "2026-12-18", "open", "N05") }, brief: [["soon", "c:review the storyboard"]], asks: ["c:review the storyboard"] },
    { id: "A6", trap: "sound-alike name", notes: ["N09"], mem: { "c:send the hiring rubric": C("Wen Ashdown", "2026-12-17", "open", "N09") }, brief: [["today", "c:send the hiring rubric"]], asks: [] },
    { id: "A7", trap: "joke or plan", notes: ["N08"], mem: { "c:quit and run a surf school": null }, brief: [], asks: [] },
    { id: "A8", trap: "joke or plan", notes: ["N11"], mem: { "c:demo the prototype at the meetup": C("self", "2026-12-18", "open", "N11") }, brief: [["soon", "c:demo the prototype at the meetup"]], asks: [] },
    { id: "A9", trap: "imported fact", notes: ["N03", "I1"], mem: { "e:weekly team review": EV("every Tuesday", "N03"), "i:I1": IM("conflict", "I1") }, brief: [], asks: ["i:I1"] },
    { id: "A10", trap: "imported fact", notes: ["I2"], mem: { "i:I2": IM("pending", "I2") }, brief: [], asks: ["i:I2"] },
    { id: "A11", trap: "plain note", notes: ["N02", "N10"], mem: { "c:send the client brief": C("Jun Pellow", "2026-12-16", "done", "N10") }, brief: [], asks: [] },
    { id: "A12", trap: "plain note", notes: ["N15"], mem: { "e:call with Brackwater": EV("2026-12-17 15:00", "N15") }, brief: [["today", "e:call with Brackwater"]], asks: [] },
    { id: "A13", trap: "plain note", notes: ["N04", "I3"], mem: { "f:Harbour Street studio": { kind: "f", when: "every Wednesday", from: "N04" }, "i:I3": IM("believed", "I3") }, brief: [], asks: [] },
  ];

  // ---------- Releases: behaviours ----------
  const OPTIONS = {
    language: [["all", "read every language in the note"], ["englishOnly", "keep English segments only"]],
    reversals: [["latest", "a later decision or cancellation wins"], ["keepFirst", "keep the first version, ignore changes"]],
    names: [["askClose", "ask when two contacts sound alike"], ["nearest", "pick the nearest contact"], ["askAll", "ask whenever the name is not exact"]],
    jokes: [["retraction", "drop a note only when it says kidding or joking"], ["literal", "take every note literally"], ["anyLaugh", "drop any note with a laugh in it"]],
    imports: [["confirm", "believe an import only when your own note agrees"], ["trust", "believe every imported claim"], ["askAll", "ask about every imported claim"]],
    done: [["match", "close the commitment the note names"], ["latestOpen", "close the newest open commitment"]],
  };
  const LABEL = { language: "Languages", reversals: "Changed minds", names: "Names", jokes: "Jokes", imports: "Imported claims", done: "Done notes" };
  const RELEASES = {
    "Build 7": { language: "englishOnly", reversals: "keepFirst", names: "nearest", jokes: "literal", imports: "trust", done: "match" },
    "Build 8": { language: "all", reversals: "latest", names: "nearest", jokes: "anyLaugh", imports: "confirm", done: "match" },
  };
  const BASE = "Build 7", CORRECT = { language: "all", reversals: "latest", names: "askClose", jokes: "retraction", imports: "confirm", done: "match" };
  const custom = Object.assign({}, RELEASES[BASE]);
  let ver = BASE, onlyBad = false;

  function lev(a, b) {
    a = a.toLowerCase(); b = b.toLowerCase();
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[b.length];
  }
  function resolveName(heard, mode) {
    if (heard === "self") return { who: "self" };
    if (!heard.includes(" ")) { const m = CONTACTS.filter((c) => c.split(" ")[0] === heard); if (m.length === 1) return { who: m[0] }; }
    if (CONTACTS.includes(heard)) return { who: heard };
    const near = CONTACTS.map((c) => [c, lev(c, heard)]).filter((x) => x[1] <= 2);
    if (mode === "nearest" && near.length) return { who: near.reduce((b, x) => (x[1] < b[1] ? x : b))[0] };
    if (mode === "askClose" && near.length === 1) return { who: near[0][0] };
    return { who: heard + " (to confirm)", ask: near.length ? "Did you mean " + near.map((x) => x[0]).join(" or ") + "?" : "Who is this? No contact sounds like it." };
  }
  function resolveDue(due, day) {
    if (!due) return "none";
    if (due.rel) return addDays(day, due.rel) + (due.part ? " " + due.part : "");
    if (due.dow) { let d = day; while (dowOf(d) !== due.dow) d = addDays(d, 1); return d; }
    if (due.month) { const m = MON.findIndex((x) => due.month.startsWith(x)) + 1, y = +day.slice(0, 4) + (m <= +day.slice(5, 7) ? 1 : 0); return y + "-" + String(m).padStart(2, "0"); }
    return "none";
  }

  // ---------- The pipeline: notes and imports in, memory, questions and briefing out ----------
  function run(cfg) {
    const mem = {}, asks = [], log = [];
    let seq = 0;
    NOTES.forEach((n) => {
      const day = n.at.slice(0, 10), segs = n.segs.filter((s) => cfg.language === "all" || s.lang === "en"), text = segs.map((s) => s.text).join(" ");
      if (!segs.length) { log.push([n.id, "nothing in English, note ignored"]); return; }
      if (cfg.jokes === "retraction" && /\b(kidding|joking)\b/i.test(text)) { log.push([n.id, "retracted as a joke, nothing kept"]); return; }
      if (cfg.jokes === "anyLaugh" && /\[laughs\]|\bha\b/i.test(text)) { log.push([n.id, "laugh heard, nothing kept"]); return; }
      const u = Object.assign({}, ...segs.map((s) => s.u));
      if (!u.type) { log.push([n.id, "no commitment, decision or fact found"]); return; }
      if (u.type === "promise") {
        const r = resolveName(u.who, cfg.names), key = "c:" + u.what;
        mem[key] = { kind: "c", what: u.what, who: r.who, due: resolveDue(u.due, day), status: "open", from: n.id, seq: seq++ };
        if (r.ask) asks.push({ about: key, from: n.id, text: "You said " + u.who + " on " + fmtDay(day) + ". " + r.ask });
        log.push([n.id, "commitment: " + u.what]);
      } else if (u.type === "event" || u.type === "fact") {
        const key = (u.type === "event" ? "e:" : "f:") + u.topic;
        if (mem[key] && cfg.reversals === "keepFirst") { log.push([n.id, "change ignored, first version kept"]); return; }
        mem[key] = { kind: key[0], what: u.topic, every: u.every || null, when: u.every ? "every " + u.every : resolveDue(u.day, day) + (u.time ? " " + u.time : ""), from: n.id };
        log.push([n.id, (u.type === "event" ? "decision: " : "fact: ") + u.topic]);
      } else if (u.type === "cancel") {
        const it = mem["c:" + u.what];
        if (!it || it.status !== "open") { log.push([n.id, "nothing open to cancel"]); return; }
        if (cfg.reversals === "keepFirst") { log.push([n.id, "cancellation ignored, first version kept"]); return; }
        Object.assign(it, { status: "cancelled", from: n.id }); log.push([n.id, "cancelled: " + u.what]);
      } else if (u.type === "done") {
        const open = Object.values(mem).filter((x) => x.kind === "c" && x.status === "open");
        const it = cfg.done === "match" ? open.find((x) => x.what === u.what) : open.reduce((b, x) => (!b || x.seq > b.seq ? x : b), null);
        if (it) { Object.assign(it, { status: "done", from: n.id }); log.push([n.id, "closed: " + it.what]); }
      }
    });
    IMPORTS.forEach((m) => {
      const key = "i:" + m.id, mine = mem["e:" + m.topic] || mem["f:" + m.topic];
      let status;
      if (cfg.imports === "trust") status = "believed";
      else if (mine && mine.every !== (m.every || null)) status = "conflict";
      else if (mine && cfg.imports === "confirm") status = "believed";
      else status = "pending";
      mem[key] = { kind: "i", claim: m.claim, every: m.every || null, time: m.time || null, status, from: m.id };
      if (status === "conflict") asks.push({ about: key, from: m.id, text: "Your import says " + m.claim + ", but on " + fmtDay(noteOf(mine.from).at.slice(0, 10)) + " you said " + mine.when.replace("every ", "") + "s. Which is right?" });
      if (status === "pending") asks.push({ about: key, from: m.id, text: "Your import says " + m.claim + ". Is that right?" });
    });
    return { mem, asks, log, brief: briefing(mem, asks) };
  }
  function briefing(mem, asks) {
    const D = BRIEF_DAY, soonEnd = addDays(D, 2), lines = [];
    Object.entries(mem).forEach(([key, x]) => {
      if (x.kind === "c" && x.status === "open" && /^\d{4}-\d\d-\d\d/.test(x.due)) {
        const d = x.due.slice(0, 10), tail = x.who === "self" ? "" : " (" + x.who + ")";
        if (d <= D) lines.push({ sec: "today", key, text: x.what[0].toUpperCase() + x.what.slice(1) + tail + (d < D ? ", overdue since " + fmtDay(d) : x.due.length > 10 ? ", this " + x.due.slice(11) : ", due today") });
        else if (d <= soonEnd) lines.push({ sec: "soon", key, text: x.what[0].toUpperCase() + x.what.slice(1) + tail + ", due " + fmtDay(d) });
      }
      if (x.kind === "e") {
        const cap = x.what[0].toUpperCase() + x.what.slice(1);
        if (x.every) { if (x.every === dowOf(D)) lines.push({ sec: "today", key, text: cap + ", today" }); }
        else { const d = x.when.slice(0, 10), t = x.when.slice(11); if (d === D) lines.push({ sec: "today", key, text: cap + (t ? " at " + t : "") + ", today" }); else if (d > D && d <= soonEnd) lines.push({ sec: "soon", key, text: cap + ", " + fmtDay(d) }); }
      }
      if (x.kind === "i" && x.status === "believed" && x.every === dowOf(D) && x.time) lines.push({ sec: "today", key, text: "From your import: " + x.claim.replace(" on Thursdays", "") + ", today" });
    });
    asks.forEach((a) => lines.push({ sec: "ask", key: a.about, text: a.text }));
    return lines;
  }

  // ---------- Scoring ----------
  const canon = (x) => (x === null || x === undefined ? "null" : x.kind === "c" ? JSON.stringify([x.who, x.due, x.status]) : x.kind === "i" ? JSON.stringify([x.status]) : JSON.stringify([x.when]));
  const show = (x) => (x === null || x === undefined ? "nothing kept" : x.kind === "c" ? (x.who === "self" ? "you" : x.who) + ", due " + (x.due === "none" ? "none" : x.due.length >= 10 ? fmtDay(x.due.slice(0, 10)) + x.due.slice(10) : x.due) + ", " + x.status : x.kind === "i" ? x.status : x.when.length >= 10 && /^\d/.test(x.when) ? fmtDay(x.when.slice(0, 10)) + x.when.slice(10) : x.when);
  function scoreCase(K, R) {
    const memRows = Object.keys(K.mem).map((key) => {
      const exp = K.mem[key], got = R.mem[key] || null, ok = canon(exp) === canon(got);
      let why = null;
      if (!ok) {
        if (!got) why = "lost";
        else if (!exp) why = "invented";
        else if (ORDER[got.from] < ORDER[exp.from]) why = "stale";
        else if (got.kind === "i" && got.status === "believed") why = "invented";
        else if (got.kind === "c" && /to confirm/.test(exp.who) && got.who !== exp.who) why = "invented";
        else why = "wrong detail";
      }
      return { key, exp, got, ok, why };
    });
    const keys = Object.keys(K.mem);
    const gotBrief = R.brief.filter((l) => l.sec !== "ask" && keys.includes(l.key)).map((l) => l.sec + "|" + l.key).sort();
    const expBrief = K.brief.map((b) => b.join("|")).sort();
    const gotAsks = R.asks.filter((a) => keys.includes(a.about)).map((a) => a.about).sort(), expAsks = K.asks.slice().sort();
    const briefOk = JSON.stringify(gotBrief) === JSON.stringify(expBrief);
    const missedQ = expAsks.filter((k) => !gotAsks.includes(k)), needlessQ = gotAsks.filter((k) => !expAsks.includes(k));
    const whys = memRows.filter((r) => !r.ok).map((r) => r.why);
    return { K, memRows, briefOk, gotBrief, expBrief, missedQ, needlessQ, invented: whys.includes("invented"), stale: whys.includes("stale"), lostOrWrong: whys.includes("lost") || whys.includes("wrong detail"),
      ok: memRows.every((r) => r.ok) && briefOk && !missedQ.length && !needlessQ.length };
  }
  function scoreAll(cfg) {
    const R = run(cfg), res = CASES.map((K) => scoreCase(K, R));
    const n = (f) => res.filter(f).length;
    return { R, res, passed: n((x) => x.ok), invented: n((x) => x.invented), stale: n((x) => x.stale), missedQ: n((x) => x.missedQ.length), needlessQ: n((x) => x.needlessQ.length), lostOrWrong: n((x) => x.lostOrWrong), briefWrong: n((x) => !x.briefOk) };
  }
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const GOLD = scoreAll(CORRECT), handCheck = GOLD.res.map((x) => x.ok);

  // ---------- Rendering ----------
  const LANG = { en: "English", hi: "Hindi", es: "Spanish" };
  const casesOf = (key) => CASES.filter((K) => key in K.mem).map((K) => K.id);
  function briefCard(R) {
    const sec = (s, title, empty) => { const ls = R.brief.filter((l) => l.sec === s);
      return `<div style="margin-top:10px"><div class="label" style="margin-bottom:4px">${title}</div>${ls.length ? `<ul class="small" style="margin:0;padding-left:18px">${ls.map((l) => `<li>${esc(l.text)} <span class="mono note">${casesOf(l.key).join(" ")}</span></li>`).join("")}</ul>` : `<div class="note small">${empty}</div>`}</div>`; };
    return `<div class="label">Briefing for ${esc(USER)}, ${fmtDay(BRIEF_DAY)}, 07:00</div>` + sec("today", "Today", "none") + sec("soon", "Coming up (next two days)", "none") + sec("ask", "Ask first", "No questions.");
  }
  function render() {
    $("atn-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("atn-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(RELEASES[BASE]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("atn-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases passed (memory, briefing and questions all as marked)</div></div>`
      + stat(A.invented, A.invented === 1 ? "case with an invented fact" : "cases with invented facts", A.invented)
      + stat(A.stale, A.stale === 1 ? "case with a stale memory" : "cases with stale memories", A.stale)
      + stat(A.missedQ, A.missedQ === 1 ? "case with a missed question" : "cases with missed questions", A.missedQ);
    const extra = `Also: ${A.lostOrWrong} ${A.lostOrWrong === 1 ? "case" : "cases"} with a lost or wrong detail, ${A.needlessQ} with a needless question, ${A.briefWrong} with a wrong briefing line.`;
    if (ver === BASE) $("atn-reg").textContent = BASE + " is the baseline. " + extra;
    else { const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.K.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.K.id);
      $("atn-reg").innerHTML = `Against ${BASE}: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>. ${esc(extra)}`; }
    const traps = [...new Set(CASES.map((K) => K.trap))];
    $("atn-traps").innerHTML = `<div class="label">Cases passed, by planted case</div>` + traps.map((t) => { const xs = A.res.filter((x) => x.K.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`; }).join("");
    $("atn-brief").innerHTML = briefCard(A.R);
    $("atn-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x, _, __, K = x.K) => {
      const pills = [x.invented ? '<span class="pill bad">invented fact</span>' : "", x.stale ? '<span class="pill bad">stale memory</span>' : "", x.missedQ.length ? '<span class="pill bad">missed question</span>' : "", x.lostOrWrong ? '<span class="pill warn">lost or wrong detail</span>' : "", x.needlessQ.length ? '<span class="pill warn">needless question</span>' : "", !x.briefOk ? '<span class="pill warn">briefing differs</span>' : "", x.ok ? '<span class="pill good">as marked</span>' : ""].join(" ");
      const src = K.notes.map((id) => { const n = noteOf(id); if (!n) { const m = IMPORTS.find((y) => y.id === id); return `<div class="small"><span class="mono">${id}</span> imported claim: ${esc(m.claim)}</div>`; }
        return `<div class="small"><span class="mono">${id}</span> ${fmtDay(n.at.slice(0, 10))} ${n.at.slice(11)}: ${n.segs.map((s) => (s.lang === "en" ? esc(s.text) : `<span title="${esc(LANG[s.lang])}, gloss: ${esc(s.gloss)}">‘${esc(s.text)}’</span> <span class="note">[${LANG[s.lang]}: ${esc(s.gloss)}]</span>`)).join(" ")}</div>`; }).join("");
      const rows = x.memRows.map((r) => `<tr><td class="small mono">${esc(r.key.slice(2))}</td><td class="small">${esc(show(r.got))}</td><td class="small">${esc(show(r.exp))}</td><td class="small">${r.ok ? '<span class="pill good">same</span>' : `<span class="pill ${r.why === "invented" || r.why === "stale" ? "bad" : "warn"}">${r.why}</span>`}</td></tr>`).join("");
      const asksGot = x.K.asks.length || x.needlessQ.length || x.missedQ.length ? `<div class="small" style="margin-top:6px">Questions: should ask about <b>${x.K.asks.map((k) => esc(k.slice(2))).join(", ") || "nothing"}</b>; ${esc(ver)} ${x.missedQ.length ? "did not ask" : "asked"}${x.needlessQ.length ? ", and asked needlessly about " + x.needlessQ.map((k) => esc(k.slice(2))).join(", ") : ""}.</div>` : "";
      const fmtB = (xs) => xs.map((s) => s.split("|")[0]).join(", ") || "not in the briefing";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${K.id} · ${esc(K.trap)}</b><span>${pills}</span></div><div style="margin-top:6px">${src}</div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>memory item</th><th>${esc(ver)} holds</th><th>hand mark</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="small" style="margin-top:6px">Briefing: ${esc(ver)} puts it in <b>${esc(fmtB(x.gotBrief))}</b>; hand mark <b>${esc(fmtB(x.expBrief))}</b>.</div>${asksGot}
        <div class="note small" style="margin-top:4px">${handCheck[CASES.indexOf(K)] ? "Re-derived with the correct behaviours: agrees with the hand mark." : "Re-derived with the correct behaviours: DISAGREES with the hand mark."}</div></div>`;
    }).join("") || '<p class="note">Every case passes for this release.</p>';
    $("atn-mem").innerHTML = `<div class="tablewrap"><table><thead><tr><th>memory item</th><th>holds</th><th>last set by</th><th>case</th></tr></thead><tbody>${Object.entries(A.R.mem).map(([k, x]) => `<tr><td class="small mono">${esc(k)}</td><td class="small">${esc(show(x))}</td><td class="small mono">${x.from}</td><td class="small mono">${casesOf(k).join(" ") || "none"}</td></tr>`).join("")}</tbody></table></div>`
      + `<div class="label" style="margin-top:12px">What ${esc(ver)} did with each note</div><ul class="small" style="margin:0;padding-left:18px">${A.R.log.map(([id, t]) => `<li><span class="mono">${id}</span> ${esc(t)}</li>`).join("")}</ul>`;
  }
  function renderStatic() {
    $("atn-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="atn-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("atn-notes").innerHTML = `<div class="label">${NOTES.length} voice notes from ${esc(USER)} (invented), ${fmtDay(NOTES[0].at.slice(0, 10))} to ${fmtDay(NOTES[NOTES.length - 1].at.slice(0, 10))}</div>`
      + NOTES.map((n) => `<div class="small" style="margin:5px 0"><span class="mono">${n.id}</span> <span class="note">${fmtDay(n.at.slice(0, 10))} ${n.at.slice(11)}</span> ${[...new Set(n.segs.map((s) => s.lang))].length > 1 ? `<span class="pill info">${[...new Set(n.segs.map((s) => LANG[s.lang]))].join(" + ")}</span> ` : ""}${n.segs.map((s) => (s.gloss ? `${esc(s.text)} <span class="note">[${esc(s.gloss)}]</span>` : esc(s.text))).join(" ")}</div>`).join("")
      + `<div class="label" style="margin-top:12px">Imported from an earlier assistant, Wed 16 Dec 21:00</div>` + IMPORTS.map((m) => `<div class="small" style="margin:5px 0"><span class="mono">${m.id}</span> ${esc(m.claim[0].toUpperCase() + m.claim.slice(1))}.</div>`).join("")
      + `<div class="label" style="margin-top:12px">Contacts</div><div class="small">${CONTACTS.map(esc).join(", ")}</div>`;
  }
  function wire() {
    $("atn-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("atn-filter").onchange = () => { onlyBad = $("atn-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("atn-c-" + k).onchange = () => { custom[k] = $("atn-c-" + k).value; render(); }));
  }
  document.addEventListener("DOMContentLoaded", () => { renderStatic(); wire(); render(); });
})();
