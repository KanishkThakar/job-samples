/* Schedule text to calendar parsing test set (demo). Seven invented inputs (a coach's text, a team text, a syllabus
   table, a flyer photo read as text, an edit to one practice, a plain text and a CSV) with hard cases planted on
   purpose: T/Th shorthand with a skipped holiday week, a time with no am or pm, due dates and class times in one table,
   a date range split across two lines, a single-practice edit, and series that cross the March clock change, plus a plain CSV. Every
   input is marked by hand with the right events. Each parser release is a set of behaviours that really parses the
   text into a feed (weekly rules, skipped dates, one-off edits); the feed is expanded in America/Toronto time, compared
   with the hand-marked events, and written out as iCalendar text that a structure checker reads. All inputs are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TZ = "America/Toronto", YEAR = 2027, PASTED = "2026-12-21", DEFAULT_MIN = 60;

  // Inputs and hand-marked events: [date, start, end, kind]. kind "event" or "due" (a deadline with no length).
  const G = (dates, s, e, kind) => dates.map((d) => ["2027-" + d, s, e, kind || "event"]);
  const CASES = [
    { id: "F1", trap: "T/Th shorthand, skipped week", source: "coach's text", kind: "text", text: "T/Th 7am yoga, Feb 2 to Mar 4. No class the week of Feb 15 (holiday week).",
      gold: G(["02-02", "02-04", "02-09", "02-11", "02-23", "02-25", "03-02", "03-04"], "07:00", "08:00"), note: "No end time given, so one hour by default." },
    { id: "F2", trap: "time with no am or pm", source: "team text", kind: "text", text: "Otters dryland: Wed 6:30 to 8, Jan 13 to Feb 17",
      gold: G(["01-13", "01-20", "01-27", "02-03", "02-10", "02-17"], "18:30", "20:00"), note: "Hand-marked as evening: an after-work team session." },
    { id: "F3", trap: "due dates and class times in one table", source: "syllabus", kind: "table",
      text: "FLUX 2140 · Intro to River Systems\nWeek | Class | Due\n1 (Jan 11) | Mon/Wed 10:00-11:20 |\n2 (Jan 18) | Mon/Wed 10:00-11:20 | Problem set 1, Fri Jan 22, 11:59 pm\n3 (Jan 25) | Mon/Wed 10:00-11:20 | Lab report, Fri Jan 29, 11:59 pm\n4 (Feb 1) | Mon/Wed 10:00-11:20 |",
      gold: G(["01-11", "01-13", "01-18", "01-20", "01-25", "01-27", "02-01", "02-03"], "10:00", "11:20").concat(G(["01-22", "01-29"], "23:59", "23:59", "due")), note: "Deadlines are their own events at 11:59 pm, not class meetings." },
    { id: "F4", trap: "date range split across two lines", source: "flyer photo", kind: "flyer", text: "KILNWHISTLE CLAY CLUB\nWheel throwing, all levels\nSaturdays 10:00 am - 12:00 pm\nMarch 6 -\nApril 24\nStudio B",
      gold: G(["03-06", "03-13", "03-20", "03-27", "04-03", "04-10", "04-17", "04-24"], "10:00", "12:00"), note: "Clocks go forward on Sun 14 Mar 2027; the class stays at 10:00 local time." },
    { id: "F5", trap: "edit to one practice", source: "team text plus a later edit", kind: "text", text: "Otters practice Tue/Thu 6:00 pm - 7:30 pm, Mar 2 to Mar 25", edit: "Change for Thu Mar 18 only: practice moves to 7:30 pm - 9:00 pm.",
      gold: G(["03-02", "03-04", "03-09", "03-11", "03-16", "03-23", "03-25"], "18:00", "19:30").concat(G(["03-18"], "19:30", "21:00")), note: "Only 18 Mar moves. The series also crosses the 14 Mar clock change." },
    { id: "F6", trap: "plain schedule across the clock change", source: "plain text", kind: "text", text: "Swim lessons every Monday 4:15 pm to 5:00 pm, Feb 22 to Mar 29",
      gold: G(["02-22", "03-01", "03-08", "03-15", "03-22", "03-29"], "16:15", "17:00"), note: "Clocks go forward on Sun 14 Mar 2027; lessons stay at 4:15 pm local time." },
    { id: "F7", trap: "plain schedule", source: "CSV", kind: "csv", text: "date,start,end,title,location\n2027-04-03,09:00,11:00,Spring cleanup,Lot C\n2027-04-10,09:00,11:00,Spring cleanup,Lot C\n2027-04-17,13:00,15:00,Plant sale,Greenhouse",
      gold: [["2027-04-03", "09:00", "11:00", "event"], ["2027-04-10", "09:00", "11:00", "event"], ["2027-04-17", "13:00", "15:00", "event"]], note: "" },
  ];
  CASES.forEach((c) => c.gold.sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1)));

  // Releases as behaviours. Custom starts from Parser v2 so its mistake can be fixed by hand.
  const VERSIONS = {
    "Parser v1": { skip: "ignore", ampm: "am", table: "merge", range: "line", tz: "local", edit: "series" },
    "Parser v2": { skip: "exdate", ampm: "context", table: "split", range: "join", tz: "utc", edit: "one" },
  };
  const OPTIONS = {
    skip: [["ignore", "ignore 'no class' notes"], ["exdate", "skip the dates a note names"]],
    ampm: [["am", "no am or pm: read as am"], ["context", "no am or pm: 1 to 7 is pm, 8 to 11 is am"]],
    table: [["merge", "every date in a table row is a class"], ["split", "due column becomes deadlines"]],
    range: [["line", "read each line on its own"], ["join", "join a date range across lines"]],
    tz: [["utc", "write series in UTC with the first date's offset"], ["local", "write series in local time (TZID)"]],
    edit: [["one", "an edit changes one occurrence"], ["series", "an edit changes the whole series"]],
  };
  const LABEL = { skip: "Skipped weeks", ampm: "Missing am or pm", table: "Syllabus tables", range: "Date ranges", tz: "Time zone", edit: "Edits" };
  let custom = Object.assign({}, VERSIONS["Parser v2"]);

  // Dates (YYYY-MM-DD, local) and America/Toronto offsets: daylight time from the second Sunday of March at 02:00
  // to the first Sunday of November at 02:00, UTC-4; otherwise UTC-5.
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const dms = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const addDays = (s, n) => ymd(dms(s) + n * 86400000), dow = (s) => new Date(dms(s)).getUTCDay();
  const nthSunday = (y, m, n) => { const w = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - w) % 7) + 7 * (n - 1); };
  const isDst = (ms) => { const y = new Date(ms).getUTCFullYear(); return ms >= Date.UTC(y, 2, nthSunday(y, 2, 2), 7) && ms < Date.UTC(y, 10, nthSunday(y, 10, 1), 6); };
  const offMin = (ms) => (isDst(ms) ? -240 : -300);
  const wall = (date, hm) => dms(date) + (+hm.slice(0, 2) * 60 + +hm.slice(3, 5)) * 60000;
  const toUtc = (date, hm) => { const w = wall(date, hm), g = w + 300 * 60000; return isDst(g) ? w + 240 * 60000 : g; };
  const toLocal = (ms) => { const l = ms + offMin(ms) * 60000, d = new Date(l); return [ymd(l), `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`]; };
  const addMin = (hm, n) => { const t = +hm.slice(0, 2) * 60 + +hm.slice(3, 5) + n; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
  const DAYN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (s) => `${DAYN[dow(s)]} ${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]}`;
  const ampm = (hm) => { const h = +hm.slice(0, 2), m = hm.slice(3, 5); return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`; };

  // Parser pieces.
  const MONTH_RE = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
  const DATE_RE = MONTH_RE + "\\s+(\\d{1,2})\\b", RANGE_RE = new RegExp(DATE_RE + "\\s*(?:-|to)\\s*" + DATE_RE, "i"), ONE_DATE = new RegExp(DATE_RE, "i");
  const mdate = (mon, d) => `${YEAR}-${pad(MON.findIndex((x) => x.toLowerCase() === mon.slice(0, 3).toLowerCase()) + 1)}-${pad(+d)}`;
  const DAYMAP = { m: 1, mon: 1, monday: 1, mondays: 1, t: 2, tu: 2, tue: 2, tues: 2, tuesday: 2, tuesdays: 2, w: 3, wed: 3, wednesday: 3, wednesdays: 3, th: 4, thu: 4, thur: 4, thurs: 4, thursday: 4, thursdays: 4,
    f: 5, fri: 5, friday: 5, fridays: 5, sat: 6, saturday: 6, saturdays: 6, sun: 0, sunday: 0, sundays: 0 };
  const TRANGE = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i, TONE = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i;
  const hm24 = (h, m, mer) => { h = +h; if (mer) { mer = mer.toLowerCase(); if (mer === "pm" && h < 12) h += 12; if (mer === "am" && h === 12) h = 0; } return `${pad(h)}:${pad(+(m || 0))}`; };
  function readTimes(text, cfg) {
    let m = text.match(TRANGE), start, end, found;
    if (m) {
      found = m[0];
      const sMer = m[3] || (cfg.ampm === "context" ? (+m[1] >= 1 && +m[1] <= 7) || +m[1] === 12 ? "pm" : "am" : "am");
      start = hm24(m[1], m[2], sMer);
      if (m[6]) end = hm24(m[4], m[5], m[6]);
      else { end = hm24(m[4], m[5], sMer); if (end <= start) end = hm24(m[4], m[5], sMer === "am" ? "pm" : "am"); }
      if (cfg.ampm === "am" && !m[6] && !m[3]) end = hm24(m[4], m[5], "am");
    } else if ((m = text.match(TONE))) { found = m[0]; start = hm24(m[1], m[2], m[3]); end = addMin(start, DEFAULT_MIN); }
    return start ? { start, end, found } : null;
  }
  function readDays(text) { const days = new Set(), toks = [];
    (text.match(/[A-Za-z]+(?:\/[A-Za-z]+)*/g) || []).forEach((t) => { const parts = t.toLowerCase().split("/"); if (parts.every((p) => p in DAYMAP)) { parts.forEach((p) => days.add(DAYMAP[p])); toks.push(t); } });
    return { days: [...days].sort(), toks }; }
  const datesFor = (from, to, days, skip) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) if (days.includes(dow(d)) && !skip.includes(d)) out.push(d); return out; };

  // A feed: series (weekly rule) and singles. Each parse also returns a plain-English reading.
  let uidN = 0;
  const uid = (c) => `${c.id.toLowerCase()}-${++uidN}@feed.example`;
  function parseSchedule(c, text, cfg, title0) {
    const feed = { series: [], singles: [] }, read = [];
    let rest = text, skip = [];
    const sk = rest.match(new RegExp("No (?:class|practice)[^.]*?week of " + DATE_RE + "[^.]*\\.?", "i"));
    if (sk) { rest = rest.replace(sk[0], " "); if (cfg.skip === "exdate") { const d = mdate(sk[1], sk[2]), mon = addDays(d, -((dow(d) + 6) % 7)); skip = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(mon, i)); read.push(`skips the week of ${nice(mon)}`); } else read.push("ignored the note about a skipped week"); }
    let range = null;
    if (cfg.range === "join") { const r = rest.match(RANGE_RE); if (r) { range = [mdate(r[1], r[2]), mdate(r[3], r[4])]; rest = rest.replace(r[0], " "); } }
    else rest.split("\n").some((ln) => { const r = ln.match(RANGE_RE); if (r) { range = [mdate(r[1], r[2]), mdate(r[3], r[4])]; rest = rest.replace(r[0], " "); } return !!r; });
    let single = null;
    if (!range) { const o = rest.match(ONE_DATE); if (o) { single = mdate(o[1], o[2]); rest = rest.replace(o[0], " "); } }
    const t = readTimes(rest, cfg); if (t) rest = rest.replace(t.found, " ");
    const D = readDays(rest); D.toks.forEach((k) => (rest = rest.replace(new RegExp("\\b" + k.replace("/", "\\/") + "\\b"), " ")));
    const title = title0 || rest.replace(/\bevery\b/i, " ").replace(/[,:.]+/g, " ").replace(/\s+/g, " ").trim() || "(no value)";
    if (!t) { read.push("found no time"); return { feed, read }; }
    if (range && D.days.length) {
      const dates = datesFor(range[0], range[1], D.days, []), ex = dates.filter((d) => skip.includes(d));
      if (dates.length) feed.series.push({ uid: uid(c), title, kind: "event", days: D.days, from: dates[0], until: dates[dates.length - 1], start: t.start, end: t.end, ex, over: [], utc: cfg.tz === "utc" });
      read.push(`weekly on ${D.days.map((d) => DAYN[d]).join(", ")} ${ampm(t.start)} to ${ampm(t.end)}, ${nice(range[0])} to ${nice(range[1])}`);
    } else if (single || range) { const d = single || range[0]; feed.singles.push({ uid: uid(c), title, kind: "event", date: d, start: t.start, end: t.end }); read.push(`one event on ${nice(d)} ${ampm(t.start)} to ${ampm(t.end)}`); }
    else read.push("found no dates");
    return { feed, read };
  }
  function parseTable(c, cfg) {
    const lines = c.text.split("\n"), title = lines[0].split("·")[0].trim() + " class", feed = { series: [], singles: [] }, read = [];
    let days = null, time = null; const dates = [];
    lines.slice(1).filter((l) => l.includes("|") && !/^\s*Week\b/i.test(l)).forEach((l) => {
      const [wk, cls, due] = l.split("|").map((x) => x.trim()), w = wk.match(ONE_DATE), mon = mdate(w[1], w[2]);
      const D = readDays(cls), t = readTimes(cls, cfg); days = D.days; time = t;
      D.days.forEach((d) => dates.push(addDays(mon, (d + 6) % 7)));
      if (due) {
        const dd = due.match(ONE_DATE), dt = mdate(dd[1], dd[2]), tt = readTimes(due, cfg), name = due.split(",")[0].trim();
        if (cfg.table === "split") { feed.singles.push({ uid: uid(c), title: name + " due", kind: "due", date: dt, start: tt.start, end: tt.start }); read.push(`deadline ${name} on ${nice(dt)} ${ampm(tt.start)}`); }
        else { feed.singles.push({ uid: uid(c), title, kind: "event", date: dt, start: t.start, end: t.end }); read.push(`extra class on ${nice(dt)} (from the due column)`); }
      }
    });
    dates.sort();
    feed.series.unshift({ uid: uid(c), title, kind: "event", days, from: dates[0], until: dates[dates.length - 1], start: time.start, end: time.end, ex: [], over: [], utc: cfg.tz === "utc" });
    read.unshift(`weekly on ${days.map((d) => DAYN[d]).join(", ")} ${ampm(time.start)} to ${ampm(time.end)}, ${nice(dates[0])} to ${nice(dates[dates.length - 1])}`);
    return { feed, read };
  }
  function parseCsv(c) {
    const [head, ...rows] = c.text.split("\n"), H = head.split(","), feed = { series: [], singles: [] };
    rows.forEach((r) => { const v = Object.fromEntries(r.split(",").map((x, i) => [H[i], x.trim()])); feed.singles.push({ uid: uid(c), title: v.title, kind: "event", date: v.date, start: v.start, end: v.end }); });
    return { feed, read: [`${rows.length} rows, one event each`] };
  }
  function parse(c, cfg) {
    uidN = 0;
    const out = c.kind === "table" ? parseTable(c, cfg) : c.kind === "csv" ? parseCsv(c) : parseSchedule(c, c.text, cfg, c.kind === "flyer" ? c.text.split("\n")[0].trim() : null);
    if (c.edit) {
      const o = c.edit.match(ONE_DATE), d = mdate(o[1], o[2]), t = readTimes(c.edit.replace(o[0], " "), cfg), S = out.feed.series[0];
      if (cfg.edit === "one") { S.over.push({ date: d, start: t.start, end: t.end }); out.read.push(`edit: ${nice(d)} only, now ${ampm(t.start)} to ${ampm(t.end)}`); }
      else { S.start = t.start; S.end = t.end; out.read.push(`edit: whole series now ${ampm(t.start)} to ${ampm(t.end)}`); }
    }
    out.feed.series.filter((S) => S.utc).forEach((S) => out.read.push(`series written in UTC with the UTC${offMin(toUtc(S.from, S.start)) / 60} offset of ${nice(S.from)}`));
    return out;
  }

  // Expand a feed into local occurrences, the way a calendar app would read it.
  const durMin = (a, b) => (+b.slice(0, 2) * 60 + +b.slice(3, 5)) - (+a.slice(0, 2) * 60 + +a.slice(3, 5));
  function expand(feed) {
    const occ = [];
    feed.series.forEach((S) => {
      const fixed = offMin(toUtc(S.from, S.start)), len = durMin(S.start, S.end);
      datesFor(S.from, S.until, S.days, S.ex).forEach((d) => {
        const ov = S.over.find((o) => o.date === d);
        if (ov) { occ.push({ date: d, start: ov.start, end: ov.end, kind: S.kind, title: S.title }); return; }
        if (!S.utc) { occ.push({ date: d, start: S.start, end: S.end, kind: S.kind, title: S.title }); return; }
        const [ld, lt] = toLocal(wall(d, S.start) - fixed * 60000); occ.push({ date: ld, start: lt, end: addMin(lt, len), kind: S.kind, title: S.title });
      });
    });
    feed.singles.forEach((s) => occ.push({ date: s.date, start: s.start, end: s.end, kind: s.kind, title: s.title }));
    return occ.sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
  }

  // Compare with the hand-marked events: same date and kind is the same event.
  function compare(c, occ) {
    const used = new Set(), rows = [], newT = c.edit ? (() => { const t = readTimes(c.edit, { ampm: "context" }); return t.start + "-" + t.end; })() : null;
    c.gold.forEach(([date, start, end, kind]) => {
      const i = occ.findIndex((o, j) => !used.has(j) && o.date === date && o.kind === kind);
      if (i < 0) { rows.push({ date, st: "missing", want: [start, end], kind }); return; }
      used.add(i); const o = occ[i];
      if (o.start === start && o.end === end) rows.push({ date, st: "ok", want: [start, end], got: [o.start, o.end], kind });
      else rows.push({ date, st: newT && o.start + "-" + o.end === newT ? "moved" : "wrong", want: [start, end], got: [o.start, o.end], kind });
    });
    occ.forEach((o, j) => { if (!used.has(j)) rows.push({ date: o.date, st: "extra", got: [o.start, o.end], kind: o.kind }); });
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const n = (s) => rows.filter((r) => r.st === s).length;
    return { rows, wrong: n("wrong"), missing: n("missing"), extra: n("extra"), moved: n("moved"), ok: rows.every((r) => r.st === "ok") };
  }

  // iCalendar text (RFC 5545 structure) and a structure checker.
  const icsEsc = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const icsLocal = (d, hm) => d.replace(/-/g, "") + "T" + hm.replace(":", "") + "00";
  const icsUtc = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const fold = (l) => { const out = [l.slice(0, 75)]; for (let i = 75; i < l.length; i += 74) out.push(" " + l.slice(i, i + 74)); return out; };
  const BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  function ics(feed, c) {
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sample parser//Test set//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:" + icsEsc(c.id + " sample feed"),
      "BEGIN:VTIMEZONE", "TZID:" + TZ, "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0400", "TZNAME:EDT", "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
      "BEGIN:STANDARD", "TZOFFSETFROM:-0400", "TZOFFSETTO:-0500", "TZNAME:EST", "DTSTART:19701101T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD", "END:VTIMEZONE"];
    const stamp = "DTSTAMP:" + PASTED.replace(/-/g, "") + "T120000Z";
    const times = (d, s, e) => [`DTSTART;TZID=${TZ}:${icsLocal(d, s)}`].concat(e !== s ? [`DTEND;TZID=${TZ}:${icsLocal(d, e)}`] : []);
    feed.series.forEach((S) => {
      L.push("BEGIN:VEVENT", "UID:" + S.uid, stamp, "SUMMARY:" + icsEsc(S.title));
      if (S.utc) { const fixed = offMin(toUtc(S.from, S.start)), u0 = wall(S.from, S.start) - fixed * 60000, len = durMin(S.start, S.end) * 60000;
        L.push("DTSTART:" + icsUtc(u0), "DTEND:" + icsUtc(u0 + len), `RRULE:FREQ=WEEKLY;BYDAY=${S.days.map((d) => BYDAY[d]).join(",")};UNTIL=${icsUtc(wall(S.until, S.start) - fixed * 60000)}`);
        if (S.ex.length) L.push("EXDATE:" + S.ex.map((d) => icsUtc(wall(d, S.start) - fixed * 60000)).join(","));
      } else {
        L.push(...times(S.from, S.start, S.end), `RRULE:FREQ=WEEKLY;BYDAY=${S.days.map((d) => BYDAY[d]).join(",")};UNTIL=${icsUtc(toUtc(S.until, S.start))}`);
        if (S.ex.length) L.push(`EXDATE;TZID=${TZ}:` + S.ex.map((d) => icsLocal(d, S.start)).join(","));
      }
      L.push("END:VEVENT");
      S.over.forEach((o) => L.push("BEGIN:VEVENT", "UID:" + S.uid, stamp, S.utc ? "RECURRENCE-ID:" + icsUtc(wall(o.date, S.start) - offMin(toUtc(S.from, S.start)) * 60000) : `RECURRENCE-ID;TZID=${TZ}:${icsLocal(o.date, S.start)}`, "SUMMARY:" + icsEsc(S.title), ...times(o.date, o.start, o.end), "END:VEVENT"));
    });
    feed.singles.forEach((s) => L.push("BEGIN:VEVENT", "UID:" + s.uid, stamp, "SUMMARY:" + icsEsc(s.title), ...times(s.date, s.start, s.end), "END:VEVENT"));
    L.push("END:VCALENDAR");
    return L.flatMap(fold).join("\r\n") + "\r\n";
  }
  function checkIcs(text) {
    const errs = [], raw = text.split("\r\n"); if (raw.pop() !== "") errs.push("does not end with CRLF");
    raw.forEach((l, i) => { if (l.length > 75) errs.push(`line ${i + 1} is longer than 75 octets`); });
    const lines = []; raw.forEach((l) => (l[0] === " " && lines.length ? (lines[lines.length - 1] += l.slice(1)) : lines.push(l)));
    const stack = [], tzids = new Set(), usedTz = new Set(), events = []; let cur = null;
    lines.forEach((l) => {
      const m = l.match(/^([A-Z-]+)((?:;[A-Z-]+=[^:;]+)*):(.*)$/); if (!m) { errs.push("bad line: " + l); return; }
      const [, name, params, val] = m, p = Object.fromEntries((params.match(/;[^;]+/g) || []).map((x) => x.slice(1).split("=")));
      if (name === "BEGIN") { stack.push(val); if (val === "VEVENT") cur = { props: {}, p: {} }; return; }
      if (name === "END") { if (stack.pop() !== val) errs.push("END:" + val + " does not close the open block"); if (val === "VEVENT") { events.push(cur); cur = null; } return; }
      if (p.TZID) usedTz.add(p.TZID);
      if (name === "TZID" && stack[stack.length - 1] === "VTIMEZONE") tzids.add(val);
      if (cur) { cur.props[name] = val; cur.p[name] = p; }
    });
    if (stack.length) errs.push("blocks left open: " + stack.join(", "));
    if (!/^BEGIN:VCALENDAR$/.test(lines[0] || "")) errs.push("does not start with BEGIN:VCALENDAR");
    if (!lines.includes("VERSION:2.0") || !lines.some((l) => l.startsWith("PRODID:"))) errs.push("VERSION or PRODID missing");
    usedTz.forEach((t) => { if (!tzids.has(t)) errs.push("TZID " + t + " has no VTIMEZONE"); });
    events.forEach((e, i) => {
      ["UID", "DTSTAMP", "DTSTART"].forEach((k) => { if (!e.props[k]) errs.push(`event ${i + 1} has no ${k}`); });
      const r = e.props.RRULE; if (r) { const u = (r.match(/UNTIL=([^;]+)/) || [])[1]; if (e.p.DTSTART && e.p.DTSTART.TZID && u && !/Z$/.test(u)) errs.push(`event ${i + 1}: UNTIL must be UTC when DTSTART has a TZID`); }
      if (e.props["RECURRENCE-ID"] && !events.some((f) => f.props.UID === e.props.UID && f.props.RRULE)) errs.push(`event ${i + 1}: RECURRENCE-ID with no recurring master`);
    });
    return { errs, events: events.length };
  }

  function scoreAll(cfg) {
    const res = CASES.map((c) => { const p = parse(c, cfg), occ = expand(p.feed), cmp = compare(c, occ), text = ics(p.feed, c); return { c, p, occ, cmp, text, chk: checkIcs(text) }; });
    const sum = (k) => res.reduce((t, x) => t + x.cmp[k], 0);
    return { res, wrong: sum("wrong"), missing: sum("missing"), extra: sum("extra"), moved: sum("moved"), passed: res.filter((x) => x.cmp.ok).length, badIcs: res.filter((x) => x.chk.errs.length).length };
  }

  // Rendering.
  let ver = "Parser v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const ST = { ok: ["cfz-ok", "right"], wrong: ["cfz-wrong", "wrong time"], missing: ["cfz-miss", "missing"], extra: ["cfz-extra", "extra"], moved: ["cfz-moved", "moved by the edit"] };
  const span = (t) => (t[0] === t[1] ? ampm(t[0]) : `${ampm(t[0])} to ${ampm(t[1])}`);
  function grid(x) {
    const ds = x.cmp.rows.map((r) => r.date), first = addDays(ds[0], -((dow(ds[0]) + 6) % 7)), last = ds[ds.length - 1], weeks = [];
    for (let w = first; w <= last; w = addDays(w, 7)) weeks.push(w);
    const cell = (d) => { const rs = x.cmp.rows.filter((r) => r.date === d);
      return `<td class="${rs.length ? ST[rs.find((r) => r.st !== "ok") ? rs.find((r) => r.st !== "ok").st : "ok"][0] : ""}"><div class="mono" style="font-size:11px">${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}</div>${rs.map((r) => `<div>${r.got && r.st !== "ok" ? `got ${span(r.got)}` : ""}${r.want ? `${r.got && r.st !== "ok" ? "<br>" : ""}${r.st === "ok" ? "" : "want "}${span(r.want)}` : ""}${r.kind === "due" ? " due" : ""}</div>`).join("")}</td>`; };
    return `<div class="tablewrap" style="margin-top:8px"><table class="cfz-cal"><thead><tr>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<th>${d}</th>`).join("")}</tr></thead><tbody>${weeks.map((w) => `<tr>${[0, 1, 2, 3, 4, 5, 6].map((i) => cell(addDays(w, i))).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function render() {
    $("cfz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cfz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Parser v1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cfz-stats").innerHTML = stat(A.wrong, "events at the wrong time") + stat(A.missing, "missing events") + stat(A.extra, "extra events") + stat(A.moved, "moved with a one-off edit")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">inputs parsed right${A.badIcs ? ` · ${A.badIcs} feeds fail the structure check` : " · every feed passes the iCalendar structure check"}</div></div>`;
    if (ver === "Parser v1") $("cfz-reg").innerHTML = "Parser v1 is the baseline.";
    else { const fixed = A.res.filter((x, i) => x.cmp.ok && !B.res[i].cmp.ok).map((x) => x.c.id), broke = A.res.filter((x, i) => !x.cmp.ok && B.res[i].cmp.ok).map((x) => x.c.id);
      $("cfz-reg").innerHTML = `Against Parser v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`; }
    $("cfz-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.cmp.ok).map((x) => {
      const c = x.c, k = x.cmp, tally = ["wrong", "missing", "extra", "moved"].filter((s) => k[s]).map((s) => `<span class="pill ${s === "extra" ? "warn" : "bad"}">${k[s]} ${ST[s][1]}</span>`).join(" ");
      return `<div class="case ${k.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · ${esc(c.source)}</b><span><span class="pill info">${esc(c.trap)}</span> ${k.ok ? '<span class="pill good">all events right</span>' : tally}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Pasted text</div><pre style="white-space:pre-wrap;margin:0">${esc(c.text)}${c.edit ? "\n\nLater edit: " + esc(c.edit) : ""}</pre>${c.note ? `<div class="note small" style="margin-top:6px">${esc(c.note)}</div>` : ""}</div>
        <div><div class="label">${esc(ver)} read it as</div><ul class="small" style="margin:0;padding-left:18px">${x.p.read.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><div class="small" style="margin-top:6px">${x.occ.length} events in the feed, ${c.gold.length} hand-marked.</div></div></div>
        ${grid(x)}
        <details style="margin-top:8px"><summary class="small">iCalendar feed text · ${x.chk.errs.length ? `<span class="pill bad">${x.chk.errs.length} structure problems</span>` : `<span class="pill good">valid structure, ${x.chk.events} VEVENT blocks</span>`}</summary>${x.chk.errs.length ? `<ul class="err">${x.chk.errs.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}<pre class="mono small">${esc(x.text.replace(/\r\n/g, "\n"))}</pre></details></div>`;
    }).join("") || '<p class="note">Every input parses right for this release.</p>';
  }
  function renderStatic() {
    $("cfz-custom").innerHTML = `<div class="label">Build your own parser behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cfz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cfz-rules").innerHTML = `Inputs were pasted on ${nice(PASTED)} ${PASTED.slice(0, 4)}, so dates without a year are read as ${YEAR}. Calendar time zone ${TZ}: clocks go forward on ${nice(`${YEAR}-03-${pad(nthSunday(YEAR, 2, 2))}`)} and back on ${nice(`${YEAR}-11-${pad(nthSunday(YEAR, 10, 1))}`)}. An event is matched by date and kind; times must match to the minute. Colours: <span class="cfz-key cfz-ok">right</span> <span class="cfz-key cfz-wrong">wrong time</span> <span class="cfz-key cfz-miss">missing</span> <span class="cfz-key cfz-extra">extra</span> <span class="cfz-key cfz-moved">moved by an edit</span>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cfz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cfz-filter").onchange = () => { onlyBad = $("cfz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cfz-c-" + k).onchange = () => { custom[k] = $("cfz-c-" + k).value; render(); }));
    render();
  });
})();
