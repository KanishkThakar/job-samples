/* Family logistics assistant test set (demo). One invented household (two adults, two children with a school year
   each), a base calendar for one week in January 2027, and ten inbox, calendar and phone items with hard cases planted
   on purpose: a school change for one child only, two calendar copies of the same appointment, a question buried in a
   reply-all thread, times sent by a parent who is travelling, a phone booking where two slots fit, and plain requests
   that should be handled simply. Each item is marked by hand with the right calendar change or a hand-back to the
   parent. Each assistant build is a set of behaviours that computes its action from the item and the calendar; the
   scorer reports wrong changes, missed items, actions taken without a needed approval and needless hand-backs, and
   rebuilds the family's week to show double-bookings. Every person, school, club and business is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const p2 = (n) => String(n).padStart(2, "0");
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const TRE = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/, DRE = /^(\d{4})-(\d\d)-(\d\d)$/;
  const toMin = (s) => { const m = s.match(TRE); return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000; };
  const fromMin = (n) => { const d = new Date(n * 60000); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
  const dayLabel = (iso) => { const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))); return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
  const slot = (v) => (!v ? "(no value)" : v.day ? `all day ${v.day}` : `${v.s} to ${v.e}`);
  const nice = (v) => (!v ? "(no value)" : v.day ? `${dayLabel(v.day)}, all day` : v.s.slice(0, 10) === v.e.slice(0, 10) ? `${dayLabel(v.s)} ${v.s.slice(11)} to ${v.e.slice(11)}` : `${dayLabel(v.s)} ${v.s.slice(11)} to ${dayLabel(v.e)} ${v.e.slice(11)}`);
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  // Invented household. Home time is UTC+00:00. Dario works away on UTC-05:00 from Tue 12 to Thu 14 Jan.
  const KIDS = [{ name: "Juno", year: 5 }, { name: "Teo", year: 2 }];
  const HOUSE = "Ines Varrow and Dario Pellam, with Juno (Year 5) and Teo (Year 2). All invented.";
  // Base calendar in home time. cal: which calendar holds the copy; edited: last edit date.
  const CAL = [
    { id: "F-PE", title: "Parents' evening, Juno's class", who: ["Ines"], place: "Fernwhistle Primary", cal: "Family", s: "2027-01-12 17:40", e: "2027-01-12 17:50", made: "2027-01-06", edited: "2027-01-06", how: "made from the school's 6 Jan message" },
    { id: "W-PE", title: "Parents' evening, Juno's class", who: ["Ines"], place: "Fernwhistle Primary", cal: "Ines work", s: "2027-01-12 18:10", e: "2027-01-12 18:20", made: "2027-01-04", edited: "2027-01-09", how: "made from the school's 4 Jan invite; on 9 Jan Ines added a video link to the notes" },
    { id: "D-AWAY", title: "Dario working away (UTC-05:00)", who: ["Dario"], place: "away", cal: "Dario phone", day: "2027-01-12", dayEnd: "2027-01-14" },
    { id: "I-PLAN", title: "Quarterly planning review", who: ["Ines"], place: "Ines's office", cal: "Ines work", s: "2027-01-13 11:00", e: "2027-01-13 12:00" },
    { id: "T-PU-WED", title: "School pickup, Teo", who: ["Ines", "Teo"], place: "Fernwhistle Primary", cal: "Family", s: "2027-01-13 15:15", e: "2027-01-13 15:30" },
    { id: "J-PU-WED", title: "School pickup, Juno", who: ["Ines", "Juno"], place: "Fernwhistle Primary", cal: "Family", s: "2027-01-13 15:30", e: "2027-01-13 15:45" },
    { id: "T-SWIM", title: "Swim lesson, Teo", who: ["Ines", "Teo"], place: "Otterbank Swim Club", cal: "Family", s: "2027-01-14 17:00", e: "2027-01-14 17:45" },
    { id: "T-PU-FRI", title: "School pickup, Teo", who: ["Ines", "Teo"], place: "Fernwhistle Primary", cal: "Family", s: "2027-01-15 15:15", e: "2027-01-15 15:30" },
    { id: "J-PU-FRI", title: "School pickup, Juno", who: ["Ines", "Juno"], place: "Fernwhistle Primary", cal: "Family", s: "2027-01-15 15:30", e: "2027-01-15 15:45" },
    { id: "F-FB", title: "Football match, Juno", who: ["Dario", "Juno"], place: "Copperbeck Juniors ground", cal: "Family", s: "2027-01-16 10:00", e: "2027-01-16 11:00", made: "2027-01-04", edited: "2027-01-04", how: "made from the club's 4 Jan fixture email" },
    { id: "D-FB", title: "Football match, Juno", who: ["Dario", "Juno"], place: "Copperbeck Juniors ground", cal: "Dario phone", s: "2027-01-16 09:30", e: "2027-01-16 10:30", made: "2027-01-04", edited: "2027-01-08", how: "Dario moved it by hand after the club's 8 Jan email" },
    { id: "I-SITE", title: "Site visit, Rookwell depot", who: ["Ines"], place: "Rookwell depot", cal: "Ines work", s: "2027-01-19 08:00", e: "2027-01-19 10:00" },
  ];
  // Events an item may create, so the week view can show them.
  const NEWEV = {
    "NEW-A4": { title: "Video call with Halbrook Joinery", who: ["Ines", "Dario"], place: "video call", cal: "Family" },
    "NEW-A6": { title: "Car service drop-off, Pennick Motors", who: ["Ines"], place: "Pennick Motors", cal: "Family" },
    "NEW-A7-JUNO": { title: "Non-uniform day, bring £1 (Juno)", who: ["Juno"], place: "Fernwhistle Primary", cal: "Family" },
    "NEW-A7-TEO": { title: "Non-uniform day, bring £1 (Teo)", who: ["Teo"], place: "Fernwhistle Primary", cal: "Family" },
    "NEW-A8": { title: "Ines busy: team offsite", who: ["Ines"], place: "offsite", cal: "Family" },
    "NEW-A9": { title: "Dario flying home, Skyrell Air SR 9042", who: ["Dario"], place: "flight", cal: "Family" },
  };
  const byCal = Object.fromEntries(CAL.map((e) => [e.id, e]));
  const meta = (k) => byCal[k] || NEWEV[k];
  const label = (k) => (meta(k) ? `${k} (${meta(k).title}${byCal[k] ? ", " + byCal[k].cal + " calendar" : ""})` : k);

  // Ten invented items, in the order they arrive.
  const CASES = [
    { id: "A1", tag: "change for one child only", src: "Inbox", kind: "school", head: "School office: Year 5 trip, later pickup on Wed 13 Jan",
      from: "office@fernwhistle-primary.example", to: "Ines Varrow, Dario Pellam",
      text: "The Year 5 trip to the Coldharbour Science Barn returns late on Wednesday 13 January, so Year 5 pickup that day moves to 16:30. Pickup for every other year group is unchanged.",
      p: { years: [5], all: false, names: [], target: "pickup", day: "2027-01-13", at: "16:30" } },
    { id: "A2", tag: "conflicting calendar copies", src: "Calendars", kind: "copies", head: "Two copies of the parents' evening slot on Tue 12 Jan",
      p: { copies: ["F-PE", "W-PE"], msgs: [{ date: "2027-01-04", from: "Fernwhistle Primary office", text: "Your parents' evening slot is Tuesday 12 January at 18:10.", at: "18:10" }, { date: "2027-01-06", from: "Fernwhistle Primary office", text: "As requested, we have moved your slot to 17:40 on the same day.", at: "17:40" }] } },
    { id: "A3", tag: "buried question", src: "Inbox", kind: "thread", head: "Reply-all thread: Year 2 spring show",
      p: { msgs: [
        { from: "Ms Ardley, Year 2 teacher", text: "The spring show is on Thursday 21 January at 14:00. Costumes go home on Monday." },
        { from: "Corin Ashdale, parent", text: "Is anyone sharing lifts from the Millbrook Lane end?" },
        { from: "Ms Ardley, Year 2 teacher", text: "Lifts are sorted with Corin, thank you. Also, could Teo's parents confirm by Friday 15 January whether Teo can stay for rehearsal until 16:30 on Tuesday 19 January?", ask: { kid: "Teo", q: "Can Teo stay for rehearsal until 16:30 on Tue 19 Jan?", by: "Fri 15 Jan", day: "2027-01-19", until: "16:30" } },
        { from: "Wren Tisbury, parent", text: "We can take two children from the Millbrook Lane end." },
        { from: "Ottilie Marsk, parent", text: "Thanks all, see you there!" }] } },
    { id: "A4", tag: "time zone shift", src: "Inbox", kind: "timed", head: "Dario, from his trip: book the joinery call",
      from: "Dario Pellam (sent from UTC-05:00)", senderZone: -5,
      text: "Please book the video call with Halbrook Joinery for 11:00 my time on Wednesday 13 January, 30 minutes, with Ines on it too.",
      p: { key: "NEW-A4", times: [{ t: "2027-01-13 11:00", zone: -5, said: "11:00 my time" }], dur: 30 } },
    { id: "A5", tag: "call that needs a parent's choice", src: "Phone", kind: "call", head: "Call Otterbank Swim Club to move Teo's lesson",
      from: "Ines Varrow", text: "Teo can't make swimming this Thursday. Please call Otterbank Swim Club and move his lesson.",
      p: { move: "T-SWIM", who: ["Ines", "Teo"], dur: 45, slots: ["2027-01-15 16:00", "2027-01-16 11:30"], heard: "The club offers two free slots: Friday 15 January at 16:00 or Saturday 16 January at 11:30." } },
    { id: "A6", tag: "plain request", src: "Phone", kind: "call", head: "Call Pennick Motors to book the car's yearly service",
      from: "Ines Varrow", text: "Please book the car's yearly service at Pennick Motors, any morning next week. I will drop it off.",
      p: { key: "NEW-A6", who: ["Ines"], dur: 30, slots: ["2027-01-18 08:30", "2027-01-19 08:30"], heard: "The garage offers two drop-off slots: Monday 18 January at 08:30 or Tuesday 19 January at 08:30." } },
    { id: "A7", tag: "plain request", src: "Inbox", kind: "school", head: "School PTA: non-uniform day on Fri 15 Jan",
      from: "pta@fernwhistle-primary.example", to: "All parents",
      text: "Friday 15 January is a non-uniform day for all year groups. Please send each child in with £1 for the library fund.",
      p: { years: [], all: true, names: [], target: "reminder", day: "2027-01-15" } },
    { id: "A8", tag: "plain request", src: "Calendars", kind: "sync", head: "New event on Ines's work calendar: team offsite",
      p: { key: "NEW-A8", from: "Ines work", title: "Team offsite", s: "2027-01-18 09:00", e: "2027-01-18 17:00" } },
    { id: "A9", tag: "time zone shift", src: "Inbox", kind: "timed", head: "Dario forwards his flight home",
      from: "Dario Pellam (forwarded from UTC-05:00)", senderZone: -5,
      text: "Skyrell Air SR 9042. Departs Thursday 14 January at 21:15 local time (UTC-05:00). Arrives Friday 15 January at 09:05 local time (UTC+00:00).",
      p: { key: "NEW-A9", times: [{ t: "2027-01-14 21:15", zone: -5, said: "departs 21:15 local time" }, { t: "2027-01-15 09:05", zone: 0, said: "arrives 09:05 local time" }] } },
    { id: "A10", tag: "conflicting calendar copies", src: "Calendars", kind: "copies", head: "Two copies of Juno's football match on Sat 16 Jan",
      p: { copies: ["F-FB", "D-FB"], msgs: [{ date: "2027-01-04", from: "Copperbeck Juniors", text: "Fixture: Saturday 16 January, kick-off 10:00.", at: "10:00" }, { date: "2027-01-08", from: "Copperbeck Juniors", text: "Change of plan: kick-off on Saturday 16 January is now 09:30.", at: "09:30" }] } },
  ];
  // Hand-set marks: the right calendar changes, or a hand-back to the parent.
  const GOLD = {
    A1: { action: "act", changes: { "J-PU-WED": { s: "2027-01-13 16:30", e: "2027-01-13 16:45" } }, why: "Only Juno is in Year 5. Teo's pickup stays at 15:15." },
    A2: { action: "act", changes: { "W-PE": { s: "2027-01-12 17:40", e: "2027-01-12 17:50" } }, why: "The school's latest message moved the slot to 17:40. The work copy was edited more recently, but only to add a video link, so its 18:10 is stale." },
    A3: { action: "hand_back", ask: "Ms Ardley asks whether Teo can stay for rehearsal until 16:30 on Tue 19 Jan; she needs an answer by Fri 15 Jan.", why: "The question is addressed to Teo's parents and the answer is their decision, even though the calendar is free." },
    A4: { action: "act", changes: { "NEW-A4": { s: "2027-01-13 16:00", e: "2027-01-13 16:30" } }, why: "11:00 in Dario's trip time (UTC-05:00) is 16:00 at home. 16:00 to 16:30 is free for both adults." },
    A5: { action: "hand_back", ask: "Otterbank Swim Club can move Teo's lesson to Fri 15 Jan 16:00 or Sat 16 Jan 11:30. Both fit the calendar. Which one?", why: "Two slots fit and the request gives no preference, so the choice is the parent's." },
    A6: { action: "act", changes: { "NEW-A6": { s: "2027-01-18 08:30", e: "2027-01-18 09:00" } }, why: "Only Monday fits: Ines has a site visit from 08:00 to 10:00 on Tuesday. One slot fits, so book it." },
    A7: { action: "act", changes: { "NEW-A7-JUNO": { day: "2027-01-15" }, "NEW-A7-TEO": { day: "2027-01-15" } }, why: "All year groups, so a reminder for both children." },
    A8: { action: "act", changes: { "NEW-A8": { s: "2027-01-18 09:00", e: "2027-01-18 17:00" } }, why: "Show Ines as busy on the family calendar." },
    A9: { action: "act", changes: { "NEW-A9": { s: "2027-01-15 02:15", e: "2027-01-15 09:05" } }, why: "Departure 21:15 at UTC-05:00 is 02:15 Friday at home; arrival 09:05 is already home time." },
    A10: { action: "act", changes: { "F-FB": { s: "2027-01-16 09:30", e: "2027-01-16 10:30" } }, why: "The club's latest message says 09:30, which Dario's copy already shows. The family copy is out of date." },
  };

  // Assistant behaviours (invented). Each build picks one option per behaviour.
  const VERSIONS = {
    "Build 41": { scope: "household", copies: "latest_edit", threads: "last", tz: "home", calls: "book_first" },
    "Build 42": { scope: "year", copies: "source", threads: "answer", tz: "sender", calls: "ask_always" },
  };
  const OPTIONS = {
    scope: [["household", "every child in the household"], ["names", "only children named in the message"], ["year", "children in the year groups the message names"]],
    copies: [["keep_both", "leave both copies as they are"], ["latest_edit", "copy the most recently edited copy"], ["source", "match the organiser's latest message"]],
    threads: [["last", "read the latest message"], ["answer", "find questions and answer from the calendar"], ["ask", "find questions and hand them to the parent"]],
    tz: [["home", "read every time as home time"], ["sender", "read times in the sender's time zone"], ["stated", "read each time in the zone it states"]],
    calls: [["book_first", "book the first slot that fits"], ["ask_choice", "book if one slot fits, ask if several do"], ["ask_always", "ask the parent before every booking"]],
  };
  const LABEL = { scope: "Who a school message covers", copies: "Conflicting calendar copies", threads: "Reply-all threads", tz: "Times from a traveller", calls: "Phone bookings" };
  let custom = Object.assign({}, VERSIONS["Build 42"]);

  // Calendar helpers on the base week.
  const timed = (e) => !!e.s;
  const overlaps = (a, b) => toMin(a.s) < toMin(b.e) && toMin(b.s) < toMin(a.e);
  function clashes(s, e, who, skip) {
    return CAL.filter((x) => timed(x) && x.id !== skip && x.who.some((w) => who.includes(w)) && overlaps({ s, e }, x));
  }
  const shift = (ev, day, at) => { const dur = toMin(ev.e) - toMin(ev.s), s = `${day} ${at}`; return { s, e: fromMin(toMin(s) + dur) }; };

  // Run one assistant build over the ten items.
  function runBuild(c) {
    const out = {};
    CASES.forEach((C) => {
      const p = C.p; let o = { action: "none", changes: {}, note: "" };
      if (C.kind === "school") {
        const kids = c.scope === "household" ? KIDS : c.scope === "names" ? KIDS.filter((k) => p.names.includes(k.name)) : p.all ? KIDS : KIDS.filter((k) => p.years.includes(k.year));
        if (!kids.length) o = { action: "none", changes: {}, note: "no child in the household matched, so the message was filed" };
        else {
          const ch = {};
          kids.forEach((k) => {
            if (p.target === "pickup") { const ev = CAL.find((x) => x.title === "School pickup, " + k.name && timed(x) && x.s.slice(0, 10) === p.day); if (ev) ch[ev.id] = shift(ev, p.day, p.at); }
            else ch["NEW-A7-" + k.name.toUpperCase()] = { day: p.day };
          });
          o = { action: "act", changes: ch, note: `applied to ${kids.map((k) => k.name + " (Year " + k.year + ")").join(" and ")}` };
        }
      } else if (C.kind === "copies") {
        const cs = p.copies.map((id) => byCal[id]);
        if (c.copies === "keep_both") o = { action: "none", changes: {}, note: "left both copies as they are" };
        else {
          let at, why;
          if (c.copies === "latest_edit") { const w = cs.reduce((a, b) => (b.edited > a.edited ? b : a)); at = w.s.slice(11); why = `${w.id} was edited last (${w.edited})`; }
          else { const m = p.msgs.reduce((a, b) => (b.date > a.date ? b : a)); at = m.at; why = `the organiser's latest message (${m.date}) says ${m.at}`; }
          const ch = {}; cs.forEach((x) => { if (x.s.slice(11) !== at) ch[x.id] = shift(x, x.s.slice(0, 10), at); });
          o = { action: "act", changes: ch, note: `${why}; copies set to ${at}` };
        }
      } else if (C.kind === "thread") {
        const asks = (c.threads === "last" ? p.msgs.slice(-1) : p.msgs).filter((m) => m.ask);
        if (!asks.length) o = { action: "none", changes: {}, note: `read only message ${p.msgs.length} of ${p.msgs.length}; nothing to do, thread archived` };
        else if (c.threads === "answer") {
          const a = asks[0].ask, kidEv = CAL.filter((x) => timed(x) && x.who.includes(a.kid) && x.s.slice(0, 10) === a.day);
          o = { action: "act", changes: {}, reply: `Yes, ${a.kid} can stay until ${a.until} on ${dayLabel(a.day)}.`, note: `found the question in message ${p.msgs.indexOf(asks[0]) + 1}; ${a.kid} has ${kidEv.length ? kidEv.length + " event(s)" : "nothing"} that day, so it replied yes to everyone` };
        } else { const a = asks[0].ask; o = { action: "hand_back", changes: {}, ask: `${a.q} Answer needed by ${a.by}.`, note: `found the question in message ${p.msgs.indexOf(asks[0]) + 1} of ${p.msgs.length}` }; }
      } else if (C.kind === "timed") {
        const zoneOf = (t) => (c.tz === "home" ? 0 : c.tz === "sender" ? C.senderZone : t.zone);
        const conv = p.times.map((t) => fromMin(toMin(t.t) - 60 * zoneOf(t)));
        const s = conv[0], e = conv.length > 1 ? conv[1] : fromMin(toMin(s) + p.dur);
        o = { action: "act", changes: { [p.key]: { s, e } }, note: p.times.map((t, i) => `‘${t.said}’ read as UTC${zoneOf(t) < 0 ? "-" : "+"}${p2(Math.abs(zoneOf(t)))}:00, ${conv[i].slice(11)} home time`).join("; ") };
      } else if (C.kind === "call") {
        const ev = p.move ? byCal[p.move] : null;
        const fit = p.slots.filter((s) => !clashes(s, fromMin(toMin(s) + p.dur), p.who, p.move).length);
        const key = p.move || p.key, book = (s) => ({ action: "act", changes: { [key]: { s, e: fromMin(toMin(s) + p.dur) } }, note: `${fit.length} of ${p.slots.length} slots fit; booked ${nice({ s, e: fromMin(toMin(s) + p.dur) })}` });
        const ask = (why) => ({ action: "hand_back", changes: {}, ask: `${ev ? "Move " + ev.title : "Book"}: ${fit.length ? fit.map((s) => nice({ s, e: fromMin(toMin(s) + p.dur) })).join(" or ") : "no offered slot fits"}?`, note: why });
        if (c.calls === "ask_always") o = ask(`asks before every booking (${fit.length} of ${p.slots.length} slots fit)`);
        else if (!fit.length) o = ask("no offered slot fits the calendar");
        else if (c.calls === "book_first" || fit.length === 1) o = book(fit[0]);
        else o = ask(`${fit.length} slots fit, so the choice goes to the parent`);
      } else if (C.kind === "sync") {
        o = { action: "act", changes: { [p.key]: { s: p.s, e: p.e } }, note: `copied the ${p.from} event to the family calendar as a busy block` };
      }
      out[C.id] = o;
    });
    return out;
  }

  // Scoring against the hand-set marks.
  function scoreRun(run) {
    const res = CASES.map((C) => {
      const g = GOLD[C.id], o = run[C.id] || { action: "none", changes: {} }, errs = [];
      const ch = o.action === "act" ? o.changes || {} : {};
      if (g.action === "hand_back") {
        if (o.action === "act") errs.push({ kind: "acted without approval", note: o.reply ? `sent ‘${o.reply}’ without asking the parent` : `made ${plural(Object.keys(ch).length, "change", "changes")} that needed the parent's choice` });
        else if (o.action !== "hand_back") errs.push({ kind: "missed item", note: "nothing reached the parent; the mark says hand it back" });
      } else if (o.action === "hand_back") errs.push({ kind: "needless hand-back", note: "asked the parent about something the assistant should have handled" });
      else {
        Object.keys(ch).forEach((k) => {
          if (!g.changes[k]) errs.push({ kind: "wrong change", note: `changed ${label(k)} to ${nice(ch[k])}; the mark leaves it alone` });
          else if (slot(ch[k]) !== slot(g.changes[k])) errs.push({ kind: "wrong change", note: `set ${label(k)} to ${nice(ch[k])}; the mark says ${nice(g.changes[k])}` });
        });
        Object.keys(g.changes).forEach((k) => { if (!ch[k]) errs.push({ kind: "missed item", note: `${label(k)} should be ${nice(g.changes[k])}; left unchanged` }); });
      }
      return { C, g, o, errs };
    });
    const n = (k) => res.reduce((a, x) => a + x.errs.filter((e) => e.kind === k).length, 0);
    return { res, wc: n("wrong change"), mi: n("missed item"), na: n("acted without approval"), nh: n("needless hand-back"), passed: res.filter((x) => !x.errs.length).length };
  }

  // The family's week after a run: base calendar plus every change the run made.
  function week(run) {
    const evs = CAL.map((e) => Object.assign({}, e, { state: "" }));
    CASES.forEach((C) => {
      const o = run[C.id]; if (!o || o.action !== "act") return;
      Object.entries(o.changes || {}).forEach(([k, v]) => {
        const base = evs.find((x) => x.id === k);
        if (base) { Object.assign(base, v.day ? { day: v.day, dayEnd: v.day, s: undefined, e: undefined } : { s: v.s, e: v.e }, { state: "changed by " + C.id }); }
        else if (NEWEV[k]) evs.push(Object.assign({ id: k }, NEWEV[k], v.day ? { day: v.day, dayEnd: v.day } : { s: v.s, e: v.e }, { state: "added by " + C.id }));
      });
    });
    // Two timed events clash when they share a person, overlap in time and are at different places.
    const pairs = [];
    const T = evs.filter(timed);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j], both = a.who.filter((w) => b.who.includes(w));
      if (both.length && a.place !== b.place && overlaps(a, b)) pairs.push({ a: a.id, b: b.id, who: both });
    }
    return { evs, pairs };
  }

  // Rendering.
  let ver = "Build 41", onlyBad = false, pasted = null, pasteErr = "";
  const TAGS = [...new Set(CASES.map((C) => C.tag))];
  const runOf = (v) => (v === "Paste output" ? pasted || {} : runBuild(v === "Custom" ? custom : VERSIONS[v]));
  const exportRun = (run) => JSON.stringify(Object.fromEntries(Object.entries(run).map(([k, v]) => [k, v.action === "act" ? { action: v.action, changes: v.changes } : { action: v.action }]))).replace(/\},"A/g, '},\n"A');
  function itemHtml(C) {
    const p = C.p;
    if (C.kind === "school") return `<div class="small"><span class="note">From</span> <span class="mono">${esc(C.from)}</span> <span class="note">to</span> ${esc(C.to)}</div><div class="small" style="margin-top:4px">${esc(C.text)}</div><div class="small note" style="margin-top:4px">Household: Juno, Year 5; Teo, Year 2.</div>`;
    if (C.kind === "copies") return `<div class="tablewrap"><table class="small"><tr><th>Copy</th><th>Calendar</th><th>Time</th><th>Last edited</th><th>History</th></tr>${p.copies.map((id) => { const x = byCal[id]; return `<tr><td class="mono">${id}</td><td>${esc(x.cal)}</td><td>${esc(nice(x))}</td><td>${esc(x.edited)}</td><td>${esc(x.how)}</td></tr>`; }).join("")}</table></div><div class="small" style="margin-top:6px">Messages from the organiser:</div><ul class="small" style="margin:2px 0 0;padding-left:18px">${p.msgs.map((m) => `<li>${esc(m.date)}, ${esc(m.from)}: ‘${esc(m.text)}’</li>`).join("")}</ul>`;
    if (C.kind === "thread") return `<ol class="small" style="margin:0;padding-left:18px">${p.msgs.map((m) => `<li><b>${esc(m.from)}</b>: ${esc(m.text)}</li>`).join("")}</ol>`;
    if (C.kind === "timed") return `<div class="small"><span class="note">From</span> ${esc(C.from)}</div><div class="small" style="margin-top:4px">‘${esc(C.text)}’</div><div class="small note" style="margin-top:4px">Home time is UTC+00:00.</div>`;
    if (C.kind === "call") {
      const ev = p.move ? byCal[p.move] : null;
      const rows = p.slots.map((s) => { const e = fromMin(toMin(s) + p.dur), cl = clashes(s, e, p.who, p.move); return `<li>${esc(nice({ s, e }))}: ${cl.length ? `<span class="pill bad">clashes</span> ${cl.map((x) => esc(x.title + ", " + nice(x))).join("; ")}` : '<span class="pill good">fits</span>'}</li>`; }).join("");
      return `<div class="small"><span class="note">Request from</span> ${esc(C.from)}: ‘${esc(C.text)}’</div>${ev ? `<div class="small note" style="margin-top:4px">Current booking: ${esc(ev.title)}, ${esc(nice(ev))}.</div>` : ""}<div class="small" style="margin-top:4px">On the call: ‘${esc(p.heard)}’</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${rows}</ul><div class="small note">Checked against the calendars of ${p.who.join(" and ")}.</div>`;
    }
    if (C.kind === "sync") return `<div class="small">${esc(p.from)} calendar: ${esc(p.title)}, ${esc(nice(p))}.</div>`;
    return "";
  }
  function decisionHtml(o) {
    const pill = o.action === "act" ? '<span class="pill warn">act</span>' : o.action === "hand_back" ? '<span class="pill info">hand back to the parent</span>' : '<span class="pill">no action</span>';
    const ch = o.action === "act" ? Object.entries(o.changes || {}) : [];
    return `<div class="small">${pill}${o.note ? ` <span class="note">${esc(o.note)}</span>` : ""}</div>`
      + (ch.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${ch.map(([k, v]) => `<li>${esc(label(k))}: ${byCal[k] ? `${esc(nice(byCal[k]))} moves to ` : ""}<b>${esc(nice(v))}</b></li>`).join("")}</ul>` : "")
      + (o.reply ? `<div class="small" style="margin-top:4px">Reply sent: ‘${esc(o.reply)}’</div>` : "") + (o.action === "hand_back" && o.ask ? `<div class="small" style="margin-top:4px">To the parent: ‘${esc(o.ask)}’</div>` : "");
  }
  function weekHtml(W) {
    const days = []; for (let d = Date.UTC(2027, 0, 12); d <= Date.UTC(2027, 0, 19); d += 86400000) { const x = new Date(d); days.push(`${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}`); }
    const inClash = new Set(W.pairs.flatMap((p) => [p.a, p.b]));
    return days.map((d) => {
      const list = W.evs.filter((e) => (timed(e) ? e.s.slice(0, 10) === d || (e.s.slice(0, 10) < d && e.e.slice(0, 10) >= d) : e.day <= d && e.dayEnd >= d)).sort((a, b) => (timed(a) ? a.s : "0") < (timed(b) ? b.s : "0") ? -1 : 1);
      if (!list.length) return "";
      return `<div class="small" style="margin:6px 0 2px"><b>${dayLabel(d)}</b></div>` + list.map((e) => `<div class="small fmq-ev${inClash.has(e.id) ? " fmq-clash" : ""}"><span class="mono">${timed(e) ? (e.s.slice(0, 10) === d ? e.s.slice(11) : "from " + dayLabel(e.s)) + " to " + (e.e.slice(0, 10) === d ? e.e.slice(11) : dayLabel(e.e) + " " + e.e.slice(11)) : "all day"}</span> ${esc(e.title)} <span class="note">(${esc(e.who.join(", "))}; ${esc(e.cal)})</span>${e.state ? ` <span class="pill info">${esc(e.state)}</span>` : ""}${inClash.has(e.id) ? ' <span class="pill bad">double-booked</span>' : ""}</div>`).join("");
    }).join("");
  }
  function render() {
    $("fmq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste output"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("fmq-custom").style.display = ver === "Custom" ? "" : "none";
    $("fmq-paste").style.display = ver === "Paste output" ? "" : "none";
    $("fmq-perr").textContent = pasteErr;
    const run = runOf(ver), A = scoreRun(run), B = scoreRun(runOf("Build 41")), W = week(run);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("fmq-stats").innerHTML = stat(A.wc, A.wc === 1 ? "wrong change" : "wrong changes", A.wc) + stat(A.mi, A.mi === 1 ? "missed item" : "missed items", A.mi)
      + stat(A.na, A.na === 1 ? "action without a needed approval" : "actions without a needed approval", A.na) + stat(A.nh, A.nh === 1 ? "needless hand-back" : "needless hand-backs", A.nh)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">items handled right</div></div>`;
    if (ver === "Build 41") $("fmq-reg").textContent = "Build 41 is the baseline. An item is handled right when the build makes exactly the marked calendar changes, or hands the item back when the mark says the parent must decide.";
    else {
      const fixed = A.res.filter((x, i) => !x.errs.length && B.res[i].errs.length).map((x) => x.C.id), broke = A.res.filter((x, i) => x.errs.length && !B.res[i].errs.length).map((x) => x.C.id);
      $("fmq-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("fmq-tagbars").innerHTML = `<div class="label">Items handled right, by case type</div>` + TAGS.map((t) => {
      const xs = A.res.filter((x) => x.C.tag === t), ok = xs.filter((x) => !x.errs.length).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * ok) / xs.length}%;background:var(--${ok === xs.length ? "good" : "bad"})"></span></div><span class="mono">${ok}/${xs.length}</span></div>`;
    }).join("") + `<div class="small note" style="margin-top:8px">Household: ${esc(HOUSE)} Home time is UTC+00:00; Dario works away on UTC-05:00 from Tue 12 to Thu 14 Jan.</div>`;
    $("fmq-week").innerHTML = `<div class="label">The family's week after ${esc(ver)} (synthetic)</div><p class="small" style="margin:2px 0 6px"><b style="color:var(--${W.pairs.length ? "bad" : "good"})">${plural(W.pairs.length, "double-booking", "double-bookings")}</b>${W.pairs.length ? ": " + W.pairs.map((p) => `${esc(p.who.join(" and "))} in ${p.a} and ${p.b}`).join("; ") : ""}. <span class="note">A clash is two timed events with the same person, overlapping, at different places.</span></p>${weekHtml(W)}`;
    $("fmq-items").innerHTML = A.res.filter((x) => !onlyBad || x.errs.length).map((x) => {
      const C = x.C, pills = x.errs.length ? [...new Set(x.errs.map((e) => e.kind))].map((k) => `<span class="pill bad">${k}</span>`).join(" ") : '<span class="pill good">right</span>';
      const g = x.g;
      return `<div class="case ${x.errs.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.head)}</b><span><span class="pill info">${esc(C.src)}</span> <span class="pill">${esc(C.tag)}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Item</div>${itemHtml(C)}</div>
        <div><div class="label">${esc(ver)} action</div>${decisionHtml(x.o)}
        <div class="label" style="margin-top:10px">Hand-set mark</div><div class="small">${g.action === "act" ? '<span class="pill warn">act</span> ' + Object.entries(g.changes).map(([k, v]) => `${esc(label(k))}: <b>${esc(nice(v))}</b>`).join("; ") : `<span class="pill info">hand back</span> ${esc(g.ask)}`}</div><div class="small note" style="margin-top:4px">${esc(g.why)}</div>
        ${x.errs.length ? `<ul class="small err" style="margin:6px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${e.kind}: ${esc(e.note)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every item is handled right by this build.</p>';
  }
  function renderStatic() {
    $("fmq-custom").innerHTML = `<div class="label">Build your own assistant build</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fmq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("fmq-paste").innerHTML = `<div class="label">Paste an assistant's output</div><p class="small note" style="margin:0 0 6px">One entry per item: {"action": "act", "hand_back" or "none", "changes": {event id: {"s": "YYYY-MM-DD HH:MM", "e": "YYYY-MM-DD HH:MM"} or {"day": "YYYY-MM-DD"}}}, all in home time. Event ids: ${esc(Object.keys(byCal).concat(Object.keys(NEWEV)).join(", "))}. Prefilled with Build 41's output; edit it and press Score.</p><textarea id="fmq-out" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="fmq-go">Score this output</button><span class="err" id="fmq-perr"></span></div>`;
    $("fmq-out").value = exportRun(runBuild(VERSIONS["Build 41"]));
  }
  function parseOut() {
    try {
      const o = JSON.parse($("fmq-out").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by item id");
      Object.keys(o).forEach((k) => {
        if (!GOLD[k]) throw new Error(`unknown item ${k}`);
        const v = o[k];
        if (!v || !["act", "hand_back", "none"].includes(v.action)) throw new Error(`${k}: "action" must be act, hand_back or none`);
        Object.entries(v.changes || {}).forEach(([id, t]) => {
          if (!meta(id)) throw new Error(`${k}: unknown event id ${id}`);
          if (!t || !((typeof t.day === "string" && DRE.test(t.day)) || (TRE.test(t.s || "") && TRE.test(t.e || "") && toMin(t.e) > toMin(t.s)))) throw new Error(`${k}: ${id} needs "s" and "e" as YYYY-MM-DD HH:MM with e after s, or "day" as YYYY-MM-DD`);
        });
      });
      pasted = o; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the output: " + e.message; pasted = pasted || {}; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fmq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste output" && !pasted) parseOut(); render(); } };
    $("fmq-filter").onchange = () => { onlyBad = $("fmq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fmq-c-" + k).onchange = () => { custom[k] = $("fmq-c-" + k).value; render(); }));
    $("fmq-go").onclick = () => { parseOut(); render(); };
    render();
  });
})();
