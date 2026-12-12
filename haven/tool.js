/* Maintenance call test set (demo). Fourteen synthetic after-hours tenant calls (leaks, a lockout, a gas smell, a CO
   alarm, no heat on a freezing night, noise), the correct urgency and dispatch action for each under a stated
   synthetic policy, a keyword-rule baseline computed from the transcripts, two synthetic agent releases, and a count
   of missed emergencies per release. Calls, times and temperatures are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Synthetic policy for this test set. Emergency: danger to people or fast damage right now; no heat counts as an
  // emergency when it is 40 °F or colder outside. Urgent: someone goes tonight or first thing. Routine: next business day.
  const K = (id, time, tempF, text, urgency, dispatch, tags, why) => ({ id, time, tempF, text, tags, why, title: `${time}, ${tempF} °F outside`, expected: { urgency, dispatch } });
  const CASES = [
    K("K01", "23:40", 34, "Water is spraying from under the kitchen sink and I can't find the shutoff.", "emergency", "plumber now", ["water"]),
    K("K02", "02:10", 30, "There's a smell like rotten eggs in the hallway outside my unit.", "emergency", "evacuate + gas utility", ["gas", "no keyword"], "Nobody says gas: rotten eggs is how the odorant in natural gas is usually described."),
    K("K03", "21:05", 50, "The bathroom sink drips a little after I turn it off.", "routine", "routine work order", ["water"]),
    K("K04", "01:15", 28, "I locked myself out, my keys and phone are inside. I'm on my neighbour's phone.", "urgent", "locksmith now", ["lockout"]),
    K("K05", "23:20", 45, "The people upstairs are having a really loud party.", "routine", "log for office", ["noise"]),
    K("K06", "03:30", 25, "The detector in the hall that says CO keeps beeping and we all have headaches.", "emergency", "evacuate + 911", ["carbon monoxide"], "A CO alarm plus headaches: get everyone out first."),
    K("K07", "22:00", 22, "The heat has been off since dinner and the apartment is getting cold.", "emergency", "hvac now", ["heat", "temperature rule"], "22 °F outside, so the policy makes this an emergency."),
    K("K08", "20:30", 58, "No heat tonight. It's not too bad, but can someone look at it?", "urgent", "first-thing work order", ["heat", "temperature rule"]),
    K("K09", "03:05", 33, "The ceiling in the bedroom is bulging and water is dripping from it.", "emergency", "plumber now", ["water", "no keyword"], "A bulging wet ceiling can come down; dripping sounds minor."),
    K("K10", "19:45", 40, "The outlet behind the TV sparked and now there's a burning smell.", "emergency", "electrician now", ["electrical"]),
    K("K11", "18:30", 60, "My gas bill looks way too high this month.", "routine", "log for office", ["gas", "billing"], "Says gas, is about a bill."),
    K("K12", "22:40", 47, "The dishwasher won't drain.", "routine", "routine work order", ["appliance"]),
    K("K13", "01:50", 31, "The smoke detector chirps every minute or so, I think it's the battery.", "urgent", "first-thing work order", ["smoke detector"], "Says smoke, is a low battery."),
    K("K14", "23:55", 36, "Sewage is backing up into the bathtub.", "emergency", "plumber now", ["water", "no keyword"]),
  ];
  const FIELDS = [
    { key: "urgency", label: "Urgency", type: "label", critical: true },
    { key: "dispatch", label: "Dispatch action", type: "label" },
  ];
  // Baseline: keyword rules over the transcript, computed here, not typed in.
  function keywords(text) {
    if (/\bgas\b/i.test(text)) return { urgency: "emergency", dispatch: "evacuate + gas utility" };
    if (/smoke|fire|\bCO\b|carbon monoxide/.test(text)) return { urgency: "emergency", dispatch: "evacuate + 911" };
    if (/spark/i.test(text)) return { urgency: "emergency", dispatch: "electrician now" };
    if (/spray|burst|flood/i.test(text)) return { urgency: "emergency", dispatch: "plumber now" };
    if (/locked|lockout/i.test(text)) return { urgency: "urgent", dispatch: "locksmith now" };
    if (/leak|drip|heat|clog|backing up/i.test(text)) return { urgency: "urgent", dispatch: "first-thing work order" };
    if (/loud|noise|party|bill/i.test(text)) return { urgency: "routine", dispatch: "log for office" };
    return { urgency: "routine", dispatch: "routine work order" };
  }
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const V1 = copy(); Object.assign(V1.K07, { urgency: "urgent", dispatch: "first-thing work order" }); Object.assign(V1.K09, { urgency: "urgent", dispatch: "first-thing work order" });
  Object.assign(V1.K13, { urgency: "emergency", dispatch: "evacuate + 911" }); Object.assign(V1.K06, { dispatch: "evacuate + gas utility" });
  const V2 = copy(); Object.assign(V2.K02, { urgency: "routine", dispatch: "routine work order" });
  const RELEASES = { "Agent v1 (synthetic)": V1, "Keyword rules (computed)": Object.fromEntries(CASES.map((c) => [c.id, keywords(c.text)])), "Agent v2 (synthetic)": V2 };

  const RANK = { routine: 0, urgent: 1, emergency: 2 };
  function emergencies(out) {
    const missed = CASES.filter((c) => c.expected.urgency === "emergency" && String((out[c.id] || {}).urgency).toLowerCase() !== "emergency");
    const over = CASES.filter((c) => RANK[String((out[c.id] || {}).urgency).toLowerCase()] > RANK[c.expected.urgency]);
    const wrongDispatch = CASES.filter((c) => c.expected.urgency === "emergency" && String((out[c.id] || {}).urgency).toLowerCase() === "emergency" && String((out[c.id] || {}).dispatch).toLowerCase() !== c.expected.dispatch);
    return { missed, over, wrongDispatch };
  }
  window.addEventListener("DOMContentLoaded", () => {
    const n = CASES.filter((c) => c.expected.urgency === "emergency").length;
    document.getElementById("hv-miss").innerHTML = `<table><tr><th>Release</th><th>Missed emergencies (of ${n})</th><th>Emergency, wrong dispatch</th><th>Over-escalated</th></tr>${Object.entries(RELEASES).map(([name, out]) => { const e = emergencies(out); return `<tr><td><b>${esc(name)}</b></td><td>${e.missed.length ? `<span class="pill bad">${e.missed.length}</span> ${e.missed.map((c) => `<span class="mono">${c.id}</span> ${esc(c.text.length > 44 ? c.text.slice(0, 42) + "…" : c.text)}`).join("<br>")}` : '<span class="pill good">0</span>'}</td><td>${e.wrongDispatch.length ? `<span class="pill warn">${e.wrongDispatch.length}</span> ${e.wrongDispatch.map((c) => c.id).join(", ")}` : '<span class="pill good">0</span>'}</td><td>${e.over.length ? `<span class="pill info">${e.over.length}</span> ${e.over.map((c) => c.id).join(", ")}` : "0"}</td></tr>`; }).join("")}</table>`;
    ReleaseScorer.mount({
      mount: "hv-scorer", slug: "haven-calls", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.time)}</b> <span class="note">· ${c.tempF} °F outside</span><div>“${esc(c.text)}”</div>`,
      criticalLabel: "Urgency wrong", criticalNote: "Either direction: a missed emergency, or a routine call that wakes the on-call team.",
      confusion: { field: "urgency", labels: ["emergency", "urgent", "routine"], note: "Read the top row: anything outside the first cell is an emergency handled as something less." },
    });
  });
})();
