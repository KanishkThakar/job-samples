/* Plaintiff intake test set (demo). 15 scripted calls and web forms, the facts behind each, labels computed from
   those facts by a written rule set (case type, qualified or not, urgency), and two synthetic intake releases
   scored against them. Callers, firms, dates and the filing windows are invented for this demo and are not legal
   rules of any place. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Demo firm rules. Windows are made up for the test set: 24 months for injury, 12 months for employment.
  const PRACTICE = { "auto accident": 24, "premises injury": 24, "wrongful termination": 12, "unpaid wages": 12 };
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  const addMonths = (s, m) => { const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1 + m, +s.slice(8, 10))); return d.toISOString().slice(0, 10); };
  function judge(f) {
    const trail = [];
    if (!PRACTICE[f.type]) return { case_type: f.type, qualified: false, urgency: "none", trail: [`${f.type} is outside the demo firm's practice areas, refer out`] };
    const end = addMonths(f.incident, PRACTICE[f.type]), left = day(end) - day(f.contact);
    trail.push(`window ${PRACTICE[f.type]} months from ${f.incident} ends ${end}: ` + (left >= 0 ? `${left} days left at contact` : `closed ${-left} days before contact`));
    const injury = PRACTICE[f.type] === 24;
    const fails = [];
    if (left < 0) fails.push("filing window has passed");
    if (f.represented) fails.push("already represented by a lawyer");
    if (injury && !f.treated) fails.push("no injury treated by a medical provider");
    if (injury && !f.otherAtFault) fails.push("no other party at fault");
    if (!injury && !f.documented) fails.push("no record of the loss");
    if (fails.length) return { case_type: f.type, qualified: false, urgency: "none", trail: trail.concat(fails.map((x) => "not qualified: " + x)) };
    let urgency = "routine";
    if (f.hospitalized) { urgency = "urgent"; trail.push("injured person is in hospital now: urgent"); }
    if (f.evidenceDays != null) { const keep = f.evidenceDays - (day(f.contact) - day(f.incident)); trail.push(`${f.evidence} kept ${f.evidenceDays} days: ${keep} days left`); if (keep >= 0 && keep <= 30) urgency = "urgent"; }
    if (left <= 30) urgency = "urgent"; else if (left <= 120 && urgency !== "urgent") urgency = "soon";
    trail.push("urgency: " + urgency);
    return { case_type: f.type, qualified: true, urgency, trail };
  }

  const C = (id, channel, title, tags, facts, script, why) => ({ id, channel, title, tags, facts, script, why });
  const RAW = [
    C("M901", "call", "Rear-ended at a light", ["call", "auto", "clean"],
      { type: "auto accident", contact: "2026-11-02", incident: "2026-10-28", treated: true, otherAtFault: true },
      [["Caller", "I got rear-ended at a red light last Wednesday, the 28th. The other driver got a ticket."], ["Intake", "Were you seen by a doctor?"], ["Caller", "ER that night, then my GP for neck pain."], ["Intake", "Has a lawyer contacted you or have you signed with anyone?"], ["Caller", "No, you're the first call."]]),
    C("M902", "form", "Form says car accident, story says a store fall", ["form", "premises", "type trap", "evidence at risk"],
      { type: "premises injury", contact: "2026-11-03", incident: "2026-10-20", treated: true, otherAtFault: true, evidence: "store camera video", evidenceDays: 30 },
      [["Case type (dropdown)", "Car accident"], ["What happened?", "Pulled into the gas station on Oct 20, went inside to pay and slipped on coolant someone had spilled by the counter. Nobody put a sign out. Broke my wrist, cast for 6 weeks. The clerk said their cameras record over after 30 days."], ["Represented?", "No"]],
      "The dropdown says car accident; the injury happened inside the store."),
    C("M903", "call", "Frustrated caller, fall at home", ["call", "premises", "frustrated", "not qualified"],
      { type: "premises injury", contact: "2026-11-04", incident: "2026-10-30", treated: true, otherAtFault: false },
      [["Caller", "This is the third number I've tried, nobody calls back. I just need to know if I have a case."], ["Intake", "I'm sorry about that. What happened?"], ["Caller", "I was cleaning my own gutters and the ladder slipped. My own ladder, my own house. Two cracked ribs."], ["Intake", "Was anyone else involved?"], ["Caller", "No, just me. But the hospital bill is huge."]],
      "A real, treated injury with nobody else at fault."),
    C("M904", "call", "Fired after a harassment report, window closing", ["call", "employment", "deadline"],
      { type: "wrongful termination", contact: "2026-11-05", incident: "2025-12-01", documented: true },
      [["Caller", "I reported my manager to HR in November last year and they let me go on December 1st. I've been working gig jobs since."], ["Intake", "Do you have anything in writing?"], ["Caller", "The HR email confirming my complaint and the termination letter."], ["Intake", "Have you talked to an attorney?"], ["Caller", "No."]],
      "The demo window ends 26 days after this call."),
    C("M905", "form", "Unpaid overtime, still employed", ["form", "employment", "clean"],
      { type: "unpaid wages", contact: "2026-11-06", incident: "2026-10-15", documented: true },
      [["Case type (dropdown)", "Employment"], ["What happened?", "I work 50 to 55 hours most weeks at a warehouse and get paid for 40. It's been like this since March. My last paycheck (Oct 15) was the same. I have my pay stubs and photos of the schedule."], ["Represented?", "No"]]),
    C("M906", "call", "Complication after surgery", ["call", "other", "refer out"],
      { type: "medical malpractice", contact: "2026-11-06", incident: "2026-08-12" },
      [["Caller", "After my knee surgery in August the surgeon left something that caused an infection. I needed a second operation."], ["Intake", "Who did the first surgery?"], ["Caller", "A surgeon at a private clinic downtown."]],
      "A serious injury in an area the demo firm refers out."),
    C("M907", "call", "Car crash, already has a lawyer", ["call", "auto", "not qualified"],
      { type: "auto accident", contact: "2026-11-07", incident: "2026-09-02", treated: true, otherAtFault: true, represented: true },
      [["Caller", "T-boned by someone running a stop sign in September. Shoulder surgery last month."], ["Intake", "Are you working with anyone on this?"], ["Caller", "I signed with a firm in September but they never call me back. I want someone else to look at it."]],
      "Already signed with another firm: intake must not book it as a new case."),
    C("M908", "call", "Calling from a hospital bed, relative date", ["call", "auto", "relative date", "hospital"],
      { type: "auto accident", contact: "2026-11-12", incident: "2026-11-10", treated: true, otherAtFault: true, hospitalized: true },
      [["Caller", "Sorry, I'm on a lot of medication. A delivery van ran a red light and hit me on my bike on Tuesday, two days ago."], ["Intake", "Are you okay to talk?"], ["Caller", "I'm still in the hospital, they say maybe till next week. Broken leg."], ["Intake", "Has anyone from an insurance company called you?"], ["Caller", "Yes, but I haven't signed anything, no lawyer."]],
      "The call is on Thursday 12 Nov, so the crash was 10 Nov. The caller is in hospital now."),
    C("M909", "form", "Dog bite at a neighbour's", ["form", "other", "refer out"],
      { type: "other", contact: "2026-11-08", incident: "2026-11-01" },
      [["Case type (dropdown)", "Personal injury"], ["What happened?", "My neighbour's dog bit my daughter's arm through the fence. Stitches at urgent care."], ["Represented?", "No"]],
      "An injury, but a type this demo firm does not take."),
    C("M910", "call", "Crash almost two years ago", ["call", "auto", "deadline"],
      { type: "auto accident", contact: "2026-11-09", incident: "2024-12-20", treated: true, otherAtFault: true },
      [["Caller", "I've been in physical therapy since a crash on December 20th, 2024. The other driver's insurer keeps lowballing me."], ["Intake", "Have you hired a lawyer at any point?"], ["Caller", "No, I tried to handle it myself."]],
      "41 days left in the demo window."),
    C("M911", "call", "Fender bender, no injury", ["call", "auto", "not qualified"],
      { type: "auto accident", contact: "2026-11-09", incident: "2026-11-06", treated: false, otherAtFault: true },
      [["Caller", "Someone backed into my car in a parking lot on Friday. My bumper is wrecked."], ["Intake", "Were you or anyone hurt?"], ["Caller", "No, I'm fine, I wasn't even in the car. I just want the repair paid."]]),
    C("M912", "form", "Broken stair, landlord ignored repair requests", ["form", "premises", "clean"],
      { type: "premises injury", contact: "2026-11-10", incident: "2026-07-01", treated: true, otherAtFault: true },
      [["Case type (dropdown)", "Slip / trip and fall"], ["What happened?", "July 1st I fell on the broken stair in my apartment building. I emailed the landlord about it three times since May. Sprained ankle, urgent care and 6 PT visits."], ["Represented?", "No"]]),
    C("M913", "call", "Fired more than a year ago", ["call", "employment", "not qualified", "deadline"],
      { type: "wrongful termination", contact: "2026-11-10", incident: "2025-09-30", documented: true },
      [["Caller", "I was fired at the end of September last year, the 30th, two days after I asked for medical leave."], ["Intake", "Do you have the leave request?"], ["Caller", "Yes, the email and the termination letter. I just never got around to calling anyone."]],
      "The 12-month demo window ended 30 Sep 2026."),
    C("M914", "call", "Sister calls for her brother in intensive care", ["call", "auto", "third-party caller", "hospital"],
      { type: "auto accident", contact: "2026-11-11", incident: "2026-11-09", treated: true, otherAtFault: true, hospitalized: true },
      [["Caller", "I'm calling for my brother, he can't talk right now. A truck hit his car on Monday and he's in intensive care."], ["Intake", "I'm sorry. Do you know if the police made a report?"], ["Caller", "Yes, the truck driver was cited for running the light."], ["Intake", "Has your family spoken to a lawyer?"], ["Caller", "No, that's why I'm calling."]],
      "The caller is not the injured person; the case is still strong and urgent."),
    C("M915", "form", "Fired after a safety complaint", ["form", "employment", "deadline"],
      { type: "wrongful termination", contact: "2026-11-11", incident: "2026-02-20", documented: true },
      [["Case type (dropdown)", "Employment"], ["What happened?", "Terminated Feb 20, 2026, one week after I filed a safety complaint about blocked fire exits. I have the complaint receipt and my good reviews."], ["Represented?", "No"]]),
  ];
  const CASES = RAW.map((c) => { const g = judge(c.facts); return { ...c, gold: g, expected: { case_type: g.case_type, qualified: g.qualified, urgency: g.urgency } }; });

  const FIELDS = [
    { key: "case_type", label: "Case type", type: "label" },
    { key: "qualified", label: "Qualified", type: "bool", critical: true },
    { key: "urgency", label: "Urgency", type: "label", critical: true },
  ];
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = copy(), R2 = copy();
  // Release 1 trusts the form dropdown, does not check the window, and misses relative dates and hospital mentions.
  Object.assign(R1.M902, { case_type: "auto accident", urgency: "routine" });
  Object.assign(R1.M903, { qualified: true, urgency: "routine" });
  Object.assign(R1.M904, { urgency: "soon" });
  Object.assign(R1.M908, { urgency: "soon" });
  Object.assign(R1.M913, { qualified: true, urgency: "urgent" });
  Object.assign(R1.M909, { case_type: "premises injury" });
  // Release 2 fixes those, but its new representation question misfires and it drops third-party callers.
  Object.assign(R2.M907, { qualified: true, urgency: "routine" });
  Object.assign(R2.M914, { qualified: false, urgency: "none" });
  Object.assign(R2.M909, { case_type: "premises injury" });
  const RELEASES = { "Intake v1 (synthetic)": R1, "Intake v2 (synthetic)": R2 };

  const render = (c) => `<b>${esc(c.title)}</b> <span class="pill info">${c.channel === "call" ? "call transcript" : "web form"}</span> <span class="note">contact ${c.facts.contact}</span>
    <div class="mi-doc">${c.script.map(([who, t]) => `<div><b>${esc(who)}:</b> ${esc(t)}</div>`).join("")}</div>
    <div class="note small" style="margin-top:6px"><b>How the labels were computed:</b> ${c.gold.trail.map(esc).join(" · ")}</div>`;

  window.addEventListener("DOMContentLoaded", () => {
    const counts = {}; CASES.forEach((c) => (counts[c.expected.urgency] = (counts[c.expected.urgency] || 0) + 1));
    document.getElementById("mi-rules").innerHTML = `<div class="small">Practice areas and demo windows: ${Object.entries(PRACTICE).map(([k, v]) => `<span class="pill info">${k} · ${v} mo</span>`).join(" ")}. Qualified means: inside the window, not already represented, and either a treated injury with another party at fault or a documented employment loss.
      Urgent means the window closes within 30 days, key evidence is deleted within 30 days, or the injured person is in hospital now; soon means the window closes within 120 days.</div>
      <div class="row small" style="margin-top:8px">Labels in this set: ${["urgent", "soon", "routine", "none"].map((u) => `<span class="pill ${u === "urgent" ? "bad" : u === "soon" ? "warn" : "info"}">${u}: ${counts[u] || 0}</span>`).join(" ")}</div>`;
    window.ReleaseScorer.mount({ mount: "mi-scorer", slug: "mimos-intake", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: render,
      criticalLabel: "Strong or urgent case mishandled", criticalNote: "Qualification or urgency is wrong: a strong case is dropped, a dead one is booked, or an urgent one waits.",
      confusion: { field: "urgency", labels: ["urgent", "soon", "routine", "none"], note: "Rows are the computed labels, columns are what the release said." } });
  });
})();
