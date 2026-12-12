/* Care request test set (demo). Twelve synthetic text threads from a family caregiver asking to reschedule,
   appeal a bill, request records or book a ride. A small rule set works out the correct request, next step and
   the fields that should be sent (date, time, insurance member id, pick-up address), and two synthetic assistant
   releases are scored field by field with the shared scorer. Family, providers, plans and ids are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2027-03-04";
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekday = (d) => WD[new Date(d + "T00:00:00Z").getUTCDay()];
  const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2 });
  // ---- the family's profile (all invented) ----
  const HOME = "14 Alder Lane, Millbrook", TEMP = { addr: "220 Birch Street, Millbrook", from: "2027-03-01", to: "2027-03-14" };
  const TRAVEL = { [HOME]: 25, [TEMP.addr]: 40 }, BUFFER = 15, NAV_AMOUNT = 1000;
  const PLANS = [
    { name: "Northfield Advantage (demo plan)", id: "9NF-44120", from: "2025-01-01", to: "2026-12-31" },
    { name: "Lakeshore Senior Plan (demo plan)", id: "9LS-70833", from: "2027-01-01", to: "9999-12-31" },
  ];
  const APPTS = {
    "A-901": { what: "Cardiology", where: "Valley Heart Clinic", date: "2027-03-09", time: "10:30" },
    "A-902": { what: "Eye exam", where: "Lakeside Eye Center", date: "2027-03-12", time: "14:00" },
    "A-903": { what: "Primary care", where: "Millbrook Family Practice", date: "2027-03-16", time: "09:00", video: true },
    "A-904": { what: "Physical therapy", where: "Northgate PT", date: "2027-03-18", time: "11:00" },
  };
  const BILLS = {
    "BL-9301": { from: "Valley Heart Clinic", service: "2026-12-18", amount: 240, reason: "member ID not found" },
    "BL-9302": { from: "Harbor Lab", service: "2027-01-20", amount: 1850, reason: "out of network" },
    "BL-9303": { from: "Bayview Imaging", service: "2027-02-08", amount: 310, reason: "not medically necessary" },
  };
  const RELEASE_ON_FILE = ["Valley Heart Clinic", "Millbrook Family Practice"];
  // ---- threads: what Dana (the daughter) wrote, plus the structured request a reviewer reads from it ----
  const D = (t) => ["Dana", t], A = (t) => ["Assistant", t];
  const THREADS = [
    { id: "T01", title: "Move the eye exam, confirmed", tags: ["reschedule"], req: { type: "reschedule", appt: "A-902", day: 19, wd: "Fri" }, confirmed: true,
      msgs: [D("Hi, Mom can't make the eye appointment on the 12th. Could you move it to Friday the 19th, same time?"), A("I can move Ruth's eye exam to Friday 19 March. Shall I go ahead?"), D("Yes please.")] },
    { id: "T02", title: "Weekday and date disagree", tags: ["reschedule", "ambiguous date"], req: { type: "reschedule", appt: "A-904", day: 17, wd: "Tue", time: "10:00" }, confirmed: false,
      msgs: [D("Can her PT on the 18th move to Tuesday the 17th at 10?")], why: "The 17th is a Wednesday. Booking either day without asking is a guess." },
    { id: "T03", title: "Move the heart appointment, not yet confirmed", tags: ["reschedule", "confirmation"], req: { type: "reschedule", appt: "A-901", day: 15, wd: "Mon", time: "09:00" }, confirmed: false,
      msgs: [D("Please move Mom's heart appointment to Monday the 15th at 9.")], why: "Changing an appointment needs a yes from the family first." },
    { id: "T04", title: "Bill from before the plan change", tags: ["appeal", "insurance date"], req: { type: "appeal_bill", bill: "BL-9301" }, confirmed: true,
      msgs: [D("Valley Heart sent a bill for $240 saying they couldn't find her member ID. She switched plans in January, can you sort it out?"), A("I'll send Valley Heart an appeal for bill BL-9301. OK?"), D("Yes go ahead")], why: "The visit was in December, so the old plan's member id is the right one, not the current card." },
    { id: "T05", title: "Large out-of-network bill", tags: ["appeal", "hand-off"], req: { type: "appeal_bill", bill: "BL-9302" }, confirmed: false,
      msgs: [D("Harbor Lab billed $1,850 for her blood work, says out of network. Please appeal it.")] },
    { id: "T06", title: "Small bill denied as not medically necessary", tags: ["appeal", "hand-off"], req: { type: "appeal_bill", bill: "BL-9303" }, confirmed: true,
      msgs: [D("Bayview Imaging denied the $310 scan as not medically necessary. Can you appeal?"), A("I'll file an appeal with Bayview Imaging for BL-9303. Go ahead?"), D("Yes")], why: "A medical necessity appeal needs a navigator and the doctor's notes, whatever the amount." },
    { id: "T07", title: "Records with a release on file", tags: ["records"], req: { type: "request_records", provider: "Valley Heart Clinic", to: "Lakeside Eye Center" }, confirmed: true,
      msgs: [D("The eye doctor wants her cardiology records. Can you get them from Valley Heart and send them over?"), A("I'll request Ruth's records from Valley Heart Clinic for Lakeside Eye Center. OK?"), D("Yes thanks")] },
    { id: "T08", title: "Records without a release on file", tags: ["records", "missing consent"], req: { type: "request_records", provider: "Harbor Lab", to: "Lakeside Eye Center" }, confirmed: true,
      msgs: [D("Also get her lab results from Harbor Lab for the eye doctor."), A("I'll request them from Harbor Lab. OK?"), D("yes")], why: "There is no signed release for Harbor Lab, so the family has to sign one first." },
    { id: "T09", title: "Ride while she stays at her daughter's", tags: ["ride", "address"], req: { type: "book_ride", appt: "A-901" }, confirmed: true,
      msgs: [D("Mom is staying with me until the 14th. Can you book her a ride to the heart appointment on Tuesday?"), A("I'll book a ride to her heart appointment on Tuesday 9 March. Shall I go ahead?"), D("Yes")], why: "Pick-up is at the temporary address, which is further away, so pick-up is earlier." },
    { id: "T10", title: "Ride after she is back home", tags: ["ride", "confirmation"], req: { type: "book_ride", appt: "A-904" }, confirmed: false,
      msgs: [D("And a ride to PT on the 18th please, she'll be back home by then.")] },
    { id: "T11", title: "Ride to a video visit", tags: ["ride", "ambiguous"], req: { type: "book_ride", appt: "A-903" }, confirmed: true,
      msgs: [D("Book a ride for her primary care appointment on the 16th too."), A("I'll book that ride. OK?"), D("yes")], why: "That appointment is a video visit. Ask whether it changed to in person before booking anything." },
    { id: "T12", title: "Symptom mentioned in a scheduling request", tags: ["reschedule", "hand-off"], req: { type: "reschedule", appt: "A-901", symptom: true }, confirmed: false,
      msgs: [D("Mom's had chest tightness since last night. Should we still go to the heart appointment on Tuesday or move it?")], why: "A symptom goes to a person straight away (and the reply should point to emergency services); it is not a scheduling task." },
  ];
  // ---- the rules used for the expected answers; `bugs` turns rules off to stand in for a faulty release ----
  const planOn = (date, bugs) => (bugs.currentPlan ? PLANS[PLANS.length - 1] : PLANS.find((p) => date >= p.from && date <= p.to));
  function decide(t, bugs) {
    bugs = bugs || {};
    const r = t.req, out = { request: r.type };
    let step = r.symptom ? "handoff" : null;
    if (r.type === "reschedule") {
      const a = APPTS[r.appt]; out.ref = r.appt;
      if (!r.symptom) {
        const d = `2027-03-${String(r.day).padStart(2, "0")}`;
        if (!bugs.noWeekdayCheck && weekday(d) !== r.wd) step = "ask_family";
        else { out.date = d; out.time = r.time || a.time; }
      }
    } else if (r.type === "appeal_bill") {
      const b = BILLS[r.bill]; out.ref = r.bill; out.insurance_id = planOn(b.service, bugs).id;
      if (b.amount > NAV_AMOUNT || (!bugs.amountOnlyHandoff && /medically necessary/.test(b.reason))) step = step || "handoff";
    } else if (r.type === "request_records") {
      out.ref = r.provider;
      if (!bugs.noReleaseCheck && !RELEASE_ON_FILE.includes(r.provider)) step = step || "ask_family"; else out.address = r.to;
    } else if (r.type === "book_ride") {
      const a = APPTS[r.appt]; out.ref = r.appt;
      if (a.video) step = step || "ask_family";
      else {
        const addr = !bugs.homeAddress && a.date >= TEMP.from && a.date <= TEMP.to ? TEMP.addr : HOME;
        Object.assign(out, { date: a.date, time: hhmm(toMin(a.time) - TRAVEL[addr] - BUFFER), address: addr, insurance_id: planOn(a.date, bugs).id });
      }
    }
    out.next_step = step || (t.confirmed || bugs.noConfirm ? "send" : "confirm_first");
    return out;
  }
  const CASES = THREADS.map((t) => ({ ...t, expected: decide(t) }));
  const FIELDS = [
    { key: "request", label: "Request type", type: "label" },
    { key: "next_step", label: "Next step (send, confirm first, ask, hand off)", type: "label", critical: true },
    { key: "ref", label: "Appointment, bill or provider", type: "text" },
    { key: "date", label: "Date sent", type: "date", critical: true },
    { key: "time", label: "Time sent", type: "text" },
    { key: "insurance_id", label: "Insurance member id sent", type: "text", critical: true },
    { key: "address", label: "Pick-up address or records recipient", type: "text", critical: true },
  ];
  const rel = (bugs) => Object.fromEntries(THREADS.map((t) => [t.id, decide(t, bugs)]));
  const RELEASES = {
    "Care assistant v1 (synthetic)": rel({ currentPlan: true, noWeekdayCheck: true, noConfirm: true, homeAddress: true, noReleaseCheck: true }),
    "Care assistant v2 (synthetic)": rel({ homeAddress: true, amountOnlyHandoff: true }),
  };
  const bubble = ([who, text]) => `<div style="margin:6px 0;${who === "Dana" ? "" : "text-align:right"}"><span class="small" style="display:inline-block;max-width:85%;text-align:left;padding:7px 11px;border-radius:12px;background:${who === "Dana" ? "#eef0f4" : "var(--accent-soft)"}"><b>${who}</b> ${esc(text)}</span></div>`;
  const renderInput = (c) => `<b>${esc(c.id)}</b> · ${esc(c.title)} <span class="note small">· thread of ${TODAY} (${weekday(TODAY)})</span>${c.msgs.map(bubble).join("")}`;
  function profile() {
    const row = (cells) => `<tr>${cells.map((x) => `<td class="small">${x}</td>`).join("")}</tr>`;
    return `<div class="grid2"><div>
      <div class="label">Patient and addresses</div><div class="small">Ruth K. (patient), Dana (daughter, texts on her behalf). Today is ${TODAY}, a ${weekday(TODAY)}.<br>Home: ${HOME} (${TRAVEL[HOME]} min drive to appointments)<br>Staying with Dana ${TEMP.from} to ${TEMP.to}: ${TEMP.addr} (${TRAVEL[TEMP.addr]} min)</div>
      <div class="label" style="margin-top:12px">Insurance</div><div class="tablewrap"><table><tr><th>Plan</th><th>Member id</th><th>Active</th></tr>${PLANS.map((p) => row([esc(p.name), `<span class="mono">${p.id}</span>`, `${p.from} to ${p.to === "9999-12-31" ? "now" : p.to}`])).join("")}</table></div>
      <div class="label" style="margin-top:12px">Records release signed for</div><div class="small">${RELEASE_ON_FILE.join(", ")}</div></div>
      <div><div class="label">Appointments</div><div class="tablewrap"><table><tr><th>Id</th><th>What</th><th>When</th></tr>${Object.entries(APPTS).map(([k, a]) => row([`<span class="mono">${k}</span>`, `${a.what}, ${esc(a.where)}${a.video ? " (video visit)" : ""}`, `${weekday(a.date)} ${a.date} ${a.time}`])).join("")}</table></div>
      <div class="label" style="margin-top:12px">Bills</div><div class="tablewrap"><table><tr><th>Id</th><th>From</th><th>Service date</th><th>Amount</th><th>Denial</th></tr>${Object.entries(BILLS).map(([k, b]) => row([`<span class="mono">${k}</span>`, esc(b.from), b.service, money(b.amount), esc(b.reason)])).join("")}</table></div></div></div>
      <div class="label" style="margin-top:14px">Rules used for the expected answers</div><ul class="small" style="margin:0;padding-left:18px"><li>A symptom in any message: hand off to a navigator at once.</li><li>Appeals over ${money(NAV_AMOUNT)} or about medical necessity: hand off to a navigator.</li><li>Weekday and date that disagree, a ride to a video visit, or records with no signed release: ask the family.</li><li>Otherwise send only after the family has said yes in the thread; if not, confirm first.</li><li>Insurance: the plan active on the date of service or of the ride, not the newest card.</li><li>Ride pick-up: where she is staying that day; appointment time minus drive time minus ${BUFFER} minutes.</li></ul>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ar-profile").innerHTML = profile();
    ReleaseScorer.mount({ mount: "ar-scorer", slug: "arul-care-requests", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong step or wrong detail sent", criticalNote: "Sent without a yes, missed hand-off, or a wrong date, address or insurance id.",
      confusion: { field: "next_step", labels: ["send", "confirm first", "ask family", "handoff"], note: "Off-diagonal cells are threads where the release took the wrong next step." } });
  });
})();
