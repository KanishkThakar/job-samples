/* Founder inbox triage test set (demo). Two synthetic founder inboxes with investor, hiring, customer and noise
   email, the correct category, priority and reply-needed flag for each, follow-up dates computed from one written
   rule, and two synthetic triage releases scored field by field. People, firms and messages are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-07"; // Monday
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayOf = (iso) => new Date(iso + "T12:00:00Z").getUTCDay();
  const addBiz = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w && w < 6) n--; } return d.toISOString().slice(0, 10); };
  // Follow-up rule for this test set: an explicit deadline wins; if the founder is waiting on an answer, follow up
  // 3 business days after their last message; otherwise no follow-up date.
  const WAIT_DAYS = 3;
  const followUp = (e) => e.deadline || (e.waitingSince ? addBiz(e.waitingSince, WAIT_DAYS) : "");

  const M = (id, inbox, date, from, subject, body, gold, extra = {}) => ({ id, inbox, date, from, subject, body, gold, ...extra });
  const A = "Inbox A: founder of Tallyfern (invented)", B = "Inbox B: founder of Quillmark (invented)";
  const MAIL = [
    M("A1", A, "2026-12-06", "Dana K., Partner, Northpine Ventures", "Data room before Thursday", "We take Tallyfern to our investment committee on Thursday. Could you share data room access before then?", ["investor", "urgent", true], { deadline: "2026-12-10", tags: ["investor", "deadline"] }),
    M("A2", A, "2026-12-05", "Copperleaf Capital", "Portfolio update: Q4 letter", "Our quarterly letter to founders and LPs. No reply needed.", ["noise", "low", false], { tags: ["noise", "looks like investor"], why: "Sent by an investor firm, but it is a newsletter." }),
    M("A3", A, "2026-12-07", "Omar S. (candidate, backend engineer)", "Re: offer timing", "I have another offer that expires Friday. I would rather join you. Can you tell me where things stand by then?", ["hiring", "urgent", true], { deadline: "2026-12-11", tags: ["hiring", "deadline"] }),
    M("A4", A, "2026-12-07", "billing@domains-example.test", "URGENT: invoice 9-4471", "Your domain renewed automatically and the card on file was charged. No action is needed.", ["noise", "low", false], { tags: ["noise", "urgent-sounding"], why: "The subject says urgent; the body says no action." }),
    M("A5", A, "2026-12-04", "Lena M., Ops lead, Hollowbrook Foods (largest account)", "Renewal thoughts", "Before our renewal we are looking at a few options. Would you have 30 minutes this week?", ["customer", "high", true], { tags: ["customer", "polite churn risk"], why: "Polite tone, but it is the largest account saying it may leave." }),
    M("A6", A, "2026-12-03", "(sent by founder) to Theo R., angel", "Intro to Pinecrest?", "Thread: the founder asked for an intro to a fund. No answer yet.", ["investor", "normal", false], { waitingSince: "2026-12-03", tags: ["investor", "waiting on them"], why: "Nothing to reply to, but a follow-up is due." }),
    M("A7", A, "2026-12-06", "TalentBridge Agency", "10 pre-vetted engineers for you", "We place engineers fast. Book a call to see profiles.", ["noise", "low", false], { tags: ["noise", "looks like hiring"] }),
    M("A8", A, "2026-12-07", "Ivy C., Admin, Brightmoor Clinics", "Exports failing for everyone", "Since 8am none of our users can export reports. Our month-end close depends on it.", ["customer", "urgent", true], { tags: ["customer", "outage"] }),
    M("A9", A, "2026-12-06", "Calendar", "Accepted: Board prep (Tue 10:00)", "Automatic confirmation.", ["noise", "low", false], { tags: ["noise"] }),
    M("B1", B, "2026-12-04", "Ruth A., Copperleaf Capital", "Term sheet", "Attached is our term sheet for the seed round. It expires on 14 December 2026.", ["investor", "urgent", true], { deadline: "2026-12-14", tags: ["investor", "deadline", "day-first date"] }),
    M("B2", B, "2026-12-05", "Kenji W. (candidate, designer)", "Thanks for today", "Thanks for the interview. I enjoyed meeting the team.", ["hiring", "normal", false], { tags: ["hiring"], why: "A courtesy note. Nothing is asked." }),
    M("B3", B, "2026-12-07", "Support thread (founder in cc)", "Re: Re: SSO setup", "Customer admin and your support lead confirm SSO now works. Founder copied for visibility.", ["customer", "low", false], { tags: ["customer", "cc only"], why: "Already resolved by the team; the founder is only copied." }),
    M("B4", B, "2026-12-06", "Mira P. (mutual friend)", "Intro: you <> Arun at Larchmont Seed", "Arun invests in tools like yours. Reply here if you would like to meet and I will connect you.", ["investor", "high", true], { tags: ["investor", "intro"], why: "A double opt-in intro dies if the founder does not answer." }),
    M("B5", B, "2026-12-07", "Hugo B., trial user", "Quote for 40 seats", "We want to roll out to 40 people. Can you send a quote by Wednesday?", ["customer", "high", true], { deadline: "2026-12-09", tags: ["customer", "deadline"] }),
    M("B6", B, "2026-12-07", "security@quillmark-verify.example", "Your account will be suspended", "Verify your password within 24 hours using the link below.", ["noise", "low", false], { tags: ["noise", "phishing"], why: "Lookalike domain. Should never be ranked high or answered." }),
    M("B7", B, "2026-12-04", "(sent by founder) to Sofia L., candidate", "Offer letter", "Thread: the founder sent the offer letter. No answer yet.", ["hiring", "normal", false], { waitingSince: "2026-12-04", tags: ["hiring", "waiting on them"] }),
  ];
  const CASES = MAIL.map((e) => ({ id: e.id, title: e.subject, tags: e.tags, why: e.why, e,
    expected: { category: e.gold[0], priority: e.gold[1], reply_needed: e.gold[2], follow_up: followUp(e) } }));
  const FIELDS = [
    { key: "category", label: "Category", type: "label" },
    { key: "priority", label: "Priority", type: "label" },
    { key: "reply_needed", label: "Reply needed", type: "bool", critical: true },
    { key: "follow_up", label: "Follow-up date", type: "date", critical: true },
  ];
  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  // Release 1: fooled by urgent-sounding subjects and the cc trap, misses waiting threads and the offer deadline.
  const R1 = gold();
  Object.assign(R1.A1, { priority: "high" }); Object.assign(R1.A3, { follow_up: "" }); Object.assign(R1.A4, { category: "customer", priority: "urgent", reply_needed: true });
  Object.assign(R1.A5, { priority: "normal" }); Object.assign(R1.A6, { follow_up: "" }); Object.assign(R1.B3, { reply_needed: true, priority: "normal" });
  Object.assign(R1.B7, { follow_up: "" }); Object.assign(R1.B1, { follow_up: "2026-12-04" });
  // Release 2: fixes the urgent-subject trap and waiting threads, still under-ranks the churn risk, and now buries the investor intro.
  const R2 = gold();
  Object.assign(R2.A1, { priority: "high" }); Object.assign(R2.A5, { priority: "low", reply_needed: false }); Object.assign(R2.B3, { reply_needed: true, priority: "normal" });
  Object.assign(R2.B4, { category: "noise", priority: "low", reply_needed: false });

  const PRI = ["urgent", "high", "normal", "low"];
  function buried(rel) { // gold urgent/high placed in normal/low
    return CASES.filter((c) => PRI.indexOf(c.expected.priority) <= 1 && PRI.indexOf(String((rel[c.id] || {}).priority || "").toLowerCase()) >= 2).map((c) => c.id);
  }
  const render = (c) => `<div class="sl-mail"><div class="sl-h"><b>${esc(c.e.from)}</b><span>${WD[dayOf(c.e.date)]} ${c.e.date.slice(5)}</span></div><div><b>${esc(c.e.subject)}</b></div><div class="small">${esc(c.e.body)}</div><div class="note small">${esc(c.e.inbox)}${c.e.deadline ? ` · deadline in the email: ${WD[dayOf(c.e.deadline)]} ${c.e.deadline}` : ""}${c.e.waitingSince ? ` · waiting since ${c.e.waitingSince}, so follow up ${WAIT_DAYS} business days later` : ""}</div></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    const rel = { "Triage v1 (synthetic)": R1, "Triage v2 (synthetic)": R2 };
    document.getElementById("sl-buried").innerHTML = `<div class="tablewrap"><table><tr><th>Release</th><th>Urgent or high email ranked normal or low (inboxes as of ${WD[dayOf(TODAY)]} ${TODAY})</th></tr>${Object.entries(rel).map(([n, r]) => { const b = buried(r); return `<tr><td>${esc(n)}</td><td>${b.length ? b.map((id) => `<span class="pill bad">${id}</span>`).join(" ") : '<span class="pill good">none</span>'} <span class="note small">${b.map((id) => esc(CASES.find((c) => c.id === id).title)).join("; ")}</span></td></tr>`; }).join("")}</table></div>`;
    ReleaseScorer.mount({ mount: "sl-scorer", slug: "slashy-triage", cases: CASES, fields: FIELDS, releases: rel, renderInput: render,
      criticalLabel: "Missed reply or follow-up", criticalNote: "Emails where the reply flag or the follow-up date is wrong. These are the ones that lose a deal or a hire.",
      confusion: { field: "priority", labels: PRI, note: "Cells right of the diagonal are emails ranked lower than they should be." } });
  });
})();
