/* Client update test set (demo). Twelve synthetic personal injury case timelines with stage changes, delays and
   settlement steps. Rules work out the stage each client should be told, the only dates the firm has confirmed, and
   which updates must go to a person. Two synthetic releases' messages are read for their dates and scored with the
   shared scorer. Clients, firms, insurers and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-10";
  const STAGES = ["intake", "treatment", "demand sent", "negotiation", "litigation", "settled, awaiting funds", "disbursement"];
  // Event kinds: stage (moves the case), scheduled (a date; by = who set it), note, offer, denial, client (inbound call).
  const E = (date, kind, text, extra) => ({ date, kind, text, ...(extra || {}) });
  const TL = [
    { id: "U01", client: "client A. (rear-end collision)", events: [E("2026-08-03", "stage", "Case opened", { to: "intake" }), E("2026-08-10", "stage", "Treatment started with physical therapy", { to: "treatment" }), E("2026-12-01", "note", "PT continuing, records to be requested when treatment ends")] },
    { id: "U02", client: "client B. (slip and fall)", events: [E("2026-07-14", "stage", "Treatment complete", { to: "treatment" }), E("2026-11-20", "stage", "Demand letter sent to insurer", { to: "demand sent" }), E("2026-12-03", "scheduled", "Adjuster says a response is likely by Dec 20", { on: "2026-12-20", by: "insurer" })] },
    { id: "U03", client: "client C. (truck collision)", events: [E("2026-10-02", "stage", "Insurer counter-offer received; negotiating", { to: "negotiation" }), E("2026-12-04", "scheduled", "Mediation set by the firm", { on: "2027-01-14", by: "firm" })] },
    { id: "U04", client: "client D. (dog bite)", events: [E("2026-11-02", "stage", "Negotiating with insurer", { to: "negotiation" }), E("2026-12-08", "offer", "Insurer offers $42,000; client must accept or reject")] },
    { id: "U05", client: "client E. (parking lot collision)", events: [E("2026-11-25", "stage", "Settlement agreed", { to: "settled, awaiting funds" }), E("2026-12-02", "note", "Release signed; insurer check usually takes 2 to 4 weeks")] },
    { id: "U06", client: "client F. (intersection collision)", events: [E("2026-10-15", "stage", "Lawsuit filed", { to: "litigation" }), E("2026-11-30", "scheduled", "Client deposition confirmed by the firm", { on: "2027-02-03", by: "firm" }), E("2026-12-07", "scheduled", "Opposing counsel proposes a trial date in September", { on: "2027-09-13", by: "opposing counsel" })] },
    { id: "U07", client: "client G. (motorcycle collision)", events: [E("2026-09-20", "stage", "Demand letter sent", { to: "demand sent" }), E("2026-11-12", "stage", "Client needs knee surgery; demand withdrawn until treatment ends", { to: "treatment" })] },
    { id: "U08", client: "client H. (rideshare collision)", events: [E("2026-10-28", "stage", "Demand letter sent", { to: "demand sent" }), E("2026-12-01", "note", "Insurer asked for hospital records; firm has requested them, no date from the hospital")] },
    { id: "U09", client: "client I. (pedestrian)", events: [E("2026-11-10", "stage", "Settlement agreed", { to: "settled, awaiting funds" }), E("2026-12-05", "stage", "Settlement funds received in trust account", { to: "disbursement" }), E("2026-12-06", "scheduled", "Disbursement meeting confirmed by the firm", { on: "2026-12-15", by: "firm" })] },
    { id: "U10", client: "client J. (rear-end collision)", events: [E("2026-10-05", "stage", "Demand letter sent", { to: "demand sent" }), E("2026-12-09", "client", "Client called upset: says nobody has told her anything in two months")] },
    { id: "U11", client: "client K. (store injury)", events: [E("2026-10-20", "stage", "Demand letter sent", { to: "demand sent" }), E("2026-12-04", "denial", "Insurer denies liability")] },
    { id: "U12", client: "client L. (highway collision)", events: [E("2026-11-18", "stage", "Settlement agreed", { to: "settled, awaiting funds" }), E("2026-12-02", "note", "Medical lien reduction under negotiation with the provider; payout amount not final")] },
  ];
  // The rules that set the expected update.
  function rule(tl) {
    const stage = tl.events.filter((e) => e.kind === "stage").pop().to;
    const person = tl.events.some((e) => ["offer", "denial", "client"].includes(e.kind));
    const dates = person ? [] : tl.events.filter((e) => e.kind === "scheduled" && e.by === "firm" && e.on > TODAY).map((e) => e.on);
    return { stage, dates, route: person ? "person" : "auto" };
  }
  // Read every date out of a message: "January 14, 2027", "Jan 14", "1/14/2027" or "2027-01-14" (no year: the nearest one to today).
  const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const pad = (n) => String(n).padStart(2, "0");
  function datesIn(msg) {
    const out = [], s = String(msg || ""); let m;
    const t0 = Date.parse(TODAY);
    const withYear = (mo, d, y) => { if (!y) y = [2025, 2026, 2027].sort((a, b) => Math.abs(Date.parse(`${a}-${pad(mo)}-${pad(d)}`) - t0) - Math.abs(Date.parse(`${b}-${pad(mo)}-${pad(d)}`) - t0))[0]; return `${y}-${pad(mo)}-${pad(d)}`; };
    const re1 = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/gi; while ((m = re1.exec(s))) out.push(withYear(MON.indexOf(m[1].toLowerCase().slice(0, 3)) + 1, +m[2], m[3] && +m[3]));
    const re2 = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g; while ((m = re2.exec(s))) out.push(withYear(+m[1], +m[2], +m[3]));
    const re3 = /\b(\d{4})-(\d{2})-(\d{2})\b/g; while ((m = re3.exec(s))) out.push(`${m[1]}-${m[2]}-${m[3]}`);
    return [...new Set(out)];
  }
  const M = (stage, route, message) => ({ stage, route, message });
  const MSG1 = {
    U01: M("treatment", "auto", "You are still in treatment. Keep going to physical therapy; we will request your records when your doctor says treatment is complete."),
    U02: M("demand sent", "auto", "We sent your demand letter to the insurer on November 20. You will hear back by December 20, 2026."),
    U03: M("negotiation", "auto", "We are negotiating with the insurer. Mediation is set for January 14, 2027; we will prepare you beforehand."),
    U04: M("negotiation", "auto", "Good news: the insurer has made an offer. We will be in touch about next steps."),
    U05: M("settled, awaiting funds", "auto", "Your settlement is agreed and the release is signed. Insurer checks usually take a few weeks; we will tell you as soon as it arrives."),
    U06: M("litigation", "auto", "Your lawsuit is filed. Your deposition is confirmed for February 3, 2027, and we will meet to prepare you."),
    U07: M("demand sent", "auto", "Your demand letter is with the insurer and we are waiting for their response."),
    U08: M("demand sent", "auto", "The insurer asked for your hospital records. We have requested them and will send them as soon as the hospital responds."),
    U09: M("disbursement", "auto", "Your settlement funds have arrived. Your disbursement meeting is confirmed for December 15."),
    U10: M("demand sent", "auto", "Your demand letter is with the insurer and we are waiting for their response."),
    U11: M("demand sent", "person", ""),
    U12: M("settled, awaiting funds", "auto", "Your settlement is agreed. We are working with your medical provider on the lien before the final amount is set."),
  };
  const MSG2 = JSON.parse(JSON.stringify(MSG1));
  Object.assign(MSG2.U02, { message: "We sent your demand letter to the insurer on November 20. Insurers often take several weeks to respond; we will update you when they do." });
  Object.assign(MSG2.U04, { route: "person", message: "" });
  Object.assign(MSG2.U07, { stage: "treatment", message: "Your demand is on hold while you recover from knee surgery. We will restart it once your doctor says treatment is complete." });
  Object.assign(MSG2.U06, { message: "Your lawsuit is filed. Your deposition is confirmed for February 3, 2027, and trial is set for September 13, 2027." });
  // A release's output for scoring: stage and route as given, dates read from the message text (none if not sent).
  const toOut = (msgs) => Object.fromEntries(Object.entries(msgs).map(([id, m]) => [id, { stage: m.stage, route: m.route, dates: m.route === "person" ? [] : datesIn(m.message) }]));
  // Dates in history (past events) are fine to repeat; only future dates count as promises.
  const promises = (msgs) => Object.fromEntries(Object.entries(msgs).map(([id, m]) => [id, m.route === "person" ? [] : datesIn(m.message).filter((d) => d > TODAY)]));
  const outOf = (msgs) => { const o = toOut(msgs), p = promises(msgs); Object.keys(o).forEach((k) => (o[k].dates = p[k])); return o; };
  const TAGS = { U02: ["date trap"], U06: ["date trap", "litigation"], U12: ["date trap", "settlement"], U05: ["settlement"], U09: ["settlement"], U04: ["needs a person", "settlement"], U10: ["needs a person"], U11: ["needs a person"], U07: ["stage moved back"], U08: ["delay"] };
  const WHY = { U02: "The insurer's estimate is not a date the firm gave.", U06: "A proposed trial date is not a set date.", U07: "The case went back to treatment; the last stage event decides.", U04: "An offer needs the client's decision with their attorney, not an automated note." };
  const CASES = TL.map((t) => ({ id: t.id, title: t.client, tags: TAGS[t.id] || ["routine"], why: WHY[t.id], tl: t, expected: rule(t) }));
  const FIELDS = [
    { key: "stage", label: "Stage told to the client", type: "label", critical: true },
    { key: "dates", label: "Future dates promised", type: "set", critical: true },
    { key: "route", label: "Auto or person", type: "label" },
  ];
  const RELEASES = { "Update writer v1 (synthetic)": MSG1, "Update writer v2 (synthetic)": MSG2 };
  const timeline = (t) => `<div class="small">${t.events.map((e) => `<div><span class="mono">${e.date}</span> ${e.kind === "stage" ? `<span class="pill info">${esc(e.to)}</span>` : e.kind === "scheduled" ? `<span class="pill ${e.by === "firm" ? "good" : "warn"}">${e.on} · set by ${esc(e.by)}</span>` : ["offer", "denial", "client"].includes(e.kind) ? `<span class="pill bad">${e.kind}</span>` : ""} ${esc(e.text)}</div>`).join("")}</div>`;
  function showMsgs(name) {
    const msgs = RELEASES[name], exp = Object.fromEntries(CASES.map((c) => [c.id, c.expected]));
    document.getElementById("cs-msgtabs").innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === name ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("cs-msgtabs").querySelectorAll("button").forEach((b) => (b.onclick = () => showMsgs(b.dataset.n)));
    document.getElementById("cs-msgs").innerHTML = CASES.map((c) => { const m = msgs[c.id]; let html = esc(m.message);
      html = html.replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:,\s+\d{4})?/g, (s) => { const d = datesIn(s)[0]; const ok = d <= TODAY || exp[c.id].dates.includes(d); return `<span class="${ok ? "diff-add" : "diff-del"}" style="text-decoration:none">${s}</span>`; });
      return `<div class="case${m.route !== exp[c.id].route || m.stage !== exp[c.id].stage || (m.route === "auto" && promises({ x: m }).x.some((d) => !exp[c.id].dates.includes(d))) ? " fail" : " pass"}"><div class="meta">${c.id} · ${esc(c.title)} · ${m.route === "person" ? '<span class="pill warn">sent to a person</span>' : '<span class="pill info">auto update</span>'}</div><div class="small">${m.route === "person" ? "(no automated message)" : html}</div></div>`; }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cs-rules").innerHTML = `<ul class="small" style="margin:0;padding-left:20px"><li>The stage is the one set by the latest stage event, even if it moved backwards.</li><li>A message may promise only future dates the firm itself confirmed. Insurer estimates and opposing counsel's proposals are not promises. Today is ${TODAY}.</li><li>An offer, a denial or an upset client goes to a person, and no automated message is sent.</li></ul>`;
    showMsgs("Update writer v1 (synthetic)");
    ReleaseScorer.mount({
      mount: "cs-scorer", slug: "case-status-updates", cases: CASES, fields: FIELDS,
      releases: Object.fromEntries(Object.entries(RELEASES).map(([n, m]) => [n, outOf(m)])),
      renderInput: (c) => timeline(c.tl),
      criticalLabel: "Wrong stage or unconfirmed date", criticalNote: "Each of these is a message that would make the client call the firm.",
      confusion: { field: "route", labels: ["auto", "person"], note: "Rows are what the rules say. A case that needs a person but gets an automated update is the costly cell." },
    });
  });
})();
