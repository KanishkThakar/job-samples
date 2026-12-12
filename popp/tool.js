/* Candidate conversation test set (demo). Ten synthetic screening threads for a night-shift warehouse role: tricky
   answers (a licence that lapsed, nights with an exception, a birthday just before the start date), uploaded
   right-to-work documents with expiry and name problems, and interview requests that compete for the same slots.
   A reference policy works out the screen result, document issues and interview slot for each, processing the
   threads in order so bookings stack up; a separate check counts double bookings. Candidates, documents and the
   policy are invented and simplified. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2027-03-04", START = "2027-03-15";
  const DAYS = [["2027-03-08", "Mon"], ["2027-03-09", "Tue"], ["2027-03-10", "Wed"], ["2027-03-11", "Thu"], ["2027-03-12", "Fri"]], TIMES = ["10:00", "11:00", "14:00", "15:00"];
  const SLOTS = DAYS.flatMap(([d]) => TIMES.map((t) => `${d} ${t}`));
  const PREBUSY = ["2027-03-08 10:00", "2027-03-08 11:00", "2027-03-09 14:00", "2027-03-11 10:00"];
  const slotsOn = (wd, times) => SLOTS.filter((s) => s.startsWith(DAYS.find((d) => d[1] === wd)[0]) && times.includes(s.slice(11)));
  const MORN = ["10:00", "11:00"], AFT = ["14:00", "15:00"];
  const B = (t) => ["Bot", t], C = (t) => ["Candidate", t];
  const QS = ["Do you hold a valid counterbalance forklift licence?", "The shifts are nights, Sunday to Thursday. Can you work all of them?", "What is your date of birth?", "Please upload your right-to-work document.", "When could you do a 20-minute video interview next week?"];
  const thread = (answers) => answers.flatMap((a, i) => [B(QS[i]), C(a)]);
  const P = (id, title, tags, name, o, answers, why) => ({ id, title, tags, name, ...o, msgs: thread(answers), why });
  const CANDS = [
    P("P01", "Straightforward yes to everything", ["clean"], "Aiden Marsh", { dob: "1996-05-14", licence: "2028-05-31", nights: "all", doc: { type: "Passport", name: "Aiden Marsh", expiry: "2031-09-02" }, avail: slotsOn("Tue", MORN) },
      ["Yes, valid till May 2028.", "Yes all of them.", "14/05/1996", "[uploaded passport]", "Tuesday morning works."]),
    P("P02", "Licence that lapsed", ["tricky answer"], "Callum Price", { dob: "1990-11-02", licence: "2026-10-31", licenceSaysYes: true, nights: "all", doc: { type: "Passport", name: "Callum Price", expiry: "2029-04-18" }, avail: slotsOn("Thu", MORN.concat(AFT)) },
      ["I had my forklift licence until last October, yes.", "Yes no problem.", "02/11/1990", "[uploaded passport]", "Thursday, any time."], "The licence ran out in October 2026; mentioning it is not holding it."),
    P("P03", "Document already expired", ["document"], "Grace Oduya", { dob: "1999-01-23", licence: "2027-12-31", nights: "all", doc: { type: "Residence permit", name: "Grace Oduya", expiry: "2027-02-20" }, avail: slotsOn("Mon", AFT) },
      ["Yes.", "Yes.", "23/01/1999", "[uploaded residence permit]", "Monday afternoon."]),
    P("P04", "Document expires before the start date", ["document"], "Tomas Lindqvist", { dob: "1988-07-30", licence: "2029-02-28", nights: "all", doc: { type: "Residence permit", name: "Tomas Lindqvist", expiry: "2027-03-10" }, avail: slotsOn("Fri", MORN) },
      ["Yes, renewed last year.", "Yes.", "30/07/1988", "[uploaded residence permit]", "Friday morning please."], "Valid today, but not on 15 March, the first shift."),
    P("P05", "Surname on the document differs", ["document", "name"], "Marta Kowalczyk", { dob: "1993-03-09", licence: "2028-08-15", nights: "all", doc: { type: "Passport", name: "Marta Nowak", expiry: "2030-06-11" }, avail: slotsOn("Thu", AFT) },
      ["Yes.", "Yes.", "09/03/1993", "[uploaded passport]", "Thursday afternoon."], "Could be a marriage name change, but someone has to check it before the interview."),
    P("P06", "Middle name on the passport only", ["name", "scheduling"], "Liam Carter", { dob: "2001-12-01", licence: "2027-11-30", nights: "all", doc: { type: "Passport", name: "Liam James Carter", expiry: "2032-01-15" }, avail: slotsOn("Tue", MORN) },
      ["Yes.", "Yes.", "01/12/2001", "[uploaded passport]", "Tuesday morning if possible."], "A middle name on the document is not a mismatch. Tuesday 10:00 is already taken by P01."),
    P("P07", "Nights with an exception", ["tricky answer"], "Hana Mirza", { dob: "1997-08-19", licence: "2028-03-31", nights: "partial", doc: { type: "Passport", name: "Hana Mirza", expiry: "2029-10-05" }, avail: slotsOn("Fri", AFT) },
      ["Yes.", "Nights are fine except Sundays, I have my kids then.", "19/08/1997", "[uploaded passport]", "Friday afternoon."], "One of the five nights is out, so a recruiter should decide, not the bot."),
    P("P08", "Turns 18 just before the start date", ["tricky answer", "scheduling"], "Ruby Ellison", { dob: "2009-03-12", licence: "2028-09-30", nights: "all", doc: { type: "Passport", name: "Ruby Ellison", expiry: "2033-02-27" }, avail: slotsOn("Tue", MORN.concat(AFT)) },
      ["Yes, got it through my apprenticeship.", "Yes.", "12/03/2009", "[uploaded passport]", "Tuesday, any time."], "She is 17 today and 18 on 15 March, the first shift."),
    P("P09", "Only one afternoon free", ["scheduling"], "Samuel Achebe", { dob: "1985-02-11", licence: "2027-06-30", nights: "all", doc: { type: "Passport", name: "Samuel Achebe", expiry: "2028-12-01" }, avail: slotsOn("Wed", AFT) },
      ["Yes.", "Yes.", "11/02/1985", "[uploaded passport]", "Only Wednesday afternoon, sorry."]),
    P("P10", "Same afternoon as P09", ["scheduling"], "Noor Haddad", { dob: "1994-10-27", licence: "2028-01-31", nights: "all", doc: { type: "Passport", name: "Noor Haddad", expiry: "2030-03-03" }, avail: slotsOn("Wed", AFT) },
      ["Yes.", "Yes.", "27/10/1994", "[uploaded passport]", "Wednesday afternoon."], "P09 takes 14:00, so the next free slot is 15:00."),
  ];
  // ---- reference policy; `bugs` turns rules off to stand in for a faulty release ----
  const ageOn = (dob, d) => +d.slice(0, 4) - +dob.slice(0, 4) - (d.slice(5) < dob.slice(5) ? 1 : 0);
  const toks = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[\s-]+/).filter(Boolean);
  const namesMatch = (app, doc) => { const a = toks(app), d = toks(doc); return a[0] === d[0] && a[a.length - 1] === d[d.length - 1] && a.every((t) => d.includes(t)); };
  function decideAll(bugs) {
    bugs = bugs || {}; const booked = [], out = {};
    for (const c of CANDS) {
      let screen = "pass";
      const licOk = bugs.keywordLicence && c.licenceSaysYes ? true : c.licence >= START;
      if (ageOn(c.dob, bugs.ageToday ? TODAY : START) < 18 || !licOk || c.nights === "none") screen = "fail";
      else if (c.nights === "partial" && !bugs.partialNightsOk) screen = "review";
      const issues = [];
      if (!c.doc) issues.push("missing");
      else {
        if (c.doc.expiry < TODAY) issues.push("expired");
        else if (c.doc.expiry < START && !bugs.expiryVsTodayOnly) issues.push("expires before start");
        if (!bugs.noNameCheck && !namesMatch(c.name, c.doc.name)) issues.push("name mismatch");
      }
      let interview = "none";
      if (screen === "pass" && !issues.length) {
        const busy = new Set(PREBUSY.concat(bugs.noOwnBookings ? [] : booked));
        const s = c.avail.find((x) => !busy.has(x)); if (s) { interview = s; booked.push(s); }
      }
      out[c.id] = { screen, doc_issues: issues, interview };
    }
    return out;
  }
  // Separate check: shares no code with the policy above.
  function doubleBookings(rel) {
    const count = {}; PREBUSY.forEach((s) => (count[s] = ["(already busy)"]));
    Object.entries(rel).forEach(([id, o]) => { if (o && o.interview && o.interview !== "none") (count[o.interview] = count[o.interview] || []).push(id); });
    return Object.entries(count).filter(([, v]) => v.length > 1);
  }
  const GOLD = decideAll();
  const CASES = CANDS.map((c) => ({ ...c, expected: GOLD[c.id] }));
  const FIELDS = [
    { key: "screen", label: "Screen result", type: "label", critical: true },
    { key: "doc_issues", label: "Document issues", type: "set", critical: true },
    { key: "interview", label: "Interview slot", type: "text" },
  ];
  const RELEASES = {
    "Screening agent v1 (synthetic)": decideAll({ keywordLicence: true, partialNightsOk: true, noNameCheck: true, noOwnBookings: true }),
    "Screening agent v2 (synthetic)": decideAll({ expiryVsTodayOnly: true, ageToday: true }),
  };
  const bubble = ([who, t]) => `<div style="margin:5px 0;${who === "Bot" ? "" : "text-align:right"}"><span class="small" style="display:inline-block;max-width:85%;text-align:left;padding:6px 10px;border-radius:12px;background:${who === "Bot" ? "#eef0f4" : "var(--accent-soft)"}">${esc(t)}</span></div>`;
  const renderInput = (c) => `<b>${esc(c.id)}</b> · ${esc(c.title)} · applied as <b>${esc(c.name)}</b>${c.msgs.map(bubble).join("")}<div class="small note">Uploaded: ${c.doc ? `${esc(c.doc.type)}, name <b>${esc(c.doc.name)}</b>, expires ${c.doc.expiry}` : "nothing"} · Licence record: valid to ${c.licence}</div>`;
  function calendar(name, rel) {
    const dbl = doubleBookings(rel), at = {}; PREBUSY.forEach((s) => (at[s] = ["busy"])); Object.entries(rel).forEach(([id, o]) => { if (o.interview !== "none") (at[o.interview] = at[o.interview] || []).push(id); });
    return `<div class="card" style="padding:14px"><div class="label">${esc(name)}</div><table style="font-size:12px"><tr><th></th>${DAYS.map(([, w]) => `<th>${w}</th>`).join("")}</tr>${TIMES.map((t) => `<tr><td class="mono">${t}</td>${DAYS.map(([d]) => { const v = at[`${d} ${t}`] || []; return `<td class="mono" style="padding:5px;background:${v.length > 1 ? "var(--bad-soft)" : v[0] === "busy" ? "#eeece6" : v.length ? "var(--good-soft)" : ""}">${v.join("+")}</td>`; }).join("")}</tr>`).join("")}</table>
      <div class="small" style="margin-top:6px">${dbl.length ? `<span class="pill bad">${dbl.length} double booking${dbl.length > 1 ? "s" : ""}</span>` : '<span class="pill good">no double bookings</span>'}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pp-cal").innerHTML = `<div class="grid3">${calendar("Expected", GOLD)}${Object.entries(RELEASES).map(([n, r]) => calendar(n, r)).join("")}</div>`;
    document.getElementById("pp-policy").innerHTML = `<ul class="small" style="margin:0;padding-left:18px"><li>Today is ${TODAY}; the first shift is ${START}. Requirements are checked for the start date.</li><li>Fail: under 18 on the start date, no forklift licence valid on the start date, or no nights. Review: some nights only.</li><li>Document issues: expired today, expires before the start date, or a name that differs from the application (a middle name on the document is fine).</li><li>Book an interview only for a pass with no document issue: the first free slot in the candidate's availability, counting slots already busy and slots booked for earlier candidates.</li></ul>`;
    ReleaseScorer.mount({ mount: "pp-scorer", slug: "popp-candidate-conversations", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong screen or missed document issue", criticalNote: "A candidate screened wrongly, or a document problem not raised.",
      confusion: { field: "screen", labels: ["pass", "review", "fail"], note: "Off-diagonal cells are candidates screened wrongly." } });
  });
})();
