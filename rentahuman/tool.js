/* Proof-of-work check test set (demo). 15 synthetic submissions for in-store photo, chore video and doorstep
   delivery tasks, the evidence an agent sees for each, the accept or reject decision and reason computed by a
   written rule list, and two synthetic agent-check releases scored against them. Tasks, stores, workers and media
   are invented; media are text descriptions, not real files. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TASKS = {
    T1: { kind: "In-store photo", brief: "Photograph the cold-brew shelf at Corner Mart #9041 between 14:00 and 18:00. Price tags and the store's aisle sign must be readable.", need: ["cold-brew shelf", "price tags", "aisle sign"], window: ["14:00", "18:00"], maxM: 150 },
    T2: { kind: "Chore video", brief: "Record folding one basket of laundry, one continuous video of at least 120 s, between 09:00 and 20:00.", need: ["laundry basket", "hands folding"], window: ["09:00", "20:00"], minS: 120, maxM: 150 },
    T3: { kind: "Doorstep delivery", brief: "Photo of the parcel at the door of 9 Elm Row with the house number in frame, between 10:00 and 16:00.", need: ["parcel", "house number"], window: ["10:00", "16:00"], maxM: 60 },
  };
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  // The decision rules, checked in this order; the first that fails gives the reason.
  function judge(s) {
    const t = TASKS[s.task], trail = [];
    const rule = (ok, reason, note) => { trail.push(`${ok ? "✓" : "✗"} ${note}`); return ok ? null : reason; };
    const checks = [
      () => rule(!s.dupOf, "reused media", s.dupOf ? `same image fingerprint as ${s.dupOf}` : "no earlier copy of this media"),
      () => rule(!s.screen, "photo of a screen", s.screen ? "moiré and screen bezel: a photo of a display" : "not a photo of a screen"),
      () => rule(s.gps == null ? s.seen.includes("store sign") || s.seen.includes("house number") : s.gps <= t.maxM, "wrong place",
        s.gps == null ? "no GPS in the file, so the place must be visible in the media" : `${s.gps} m from the task location (limit ${t.maxM} m)`),
      () => rule(mins(s.time) >= mins(t.window[0]) && mins(s.time) <= mins(t.window[1]), "outside task window", `taken ${s.time}, window ${t.window.join("-")}`),
      () => { const miss = t.need.filter((n) => !s.seen.includes(n)); return rule(!miss.length, "required item missing", miss.length ? "missing: " + miss.join(", ") : "every required item visible"); },
      () => (t.minS ? rule(s.secs >= t.minS && !s.cuts, "incomplete video", `${s.secs} s, ${s.cuts || 0} cuts (need ${t.minS} s, no cuts)`) : null),
      () => rule(s.legible !== false, "unreadable", s.legible === false ? "required text cannot be read" : "required text readable"),
    ];
    for (const c of checks) { const r = c(); if (r) return { decision: "reject", reason: r, trail }; }
    return { decision: "accept", reason: "meets all checks", trail };
  }
  const S = (id, task, worker, title, tags, media, ev) => ({ id, task, worker, title, tags, media, ...ev });
  const RAW = [
    S("W901", "T1", "worker 9-114", "Clean shelf photo", ["in-store", "clean"], "Photo: cold-brew shelf, five facings, price tags sharp, aisle sign “Aisle 7 Beverages” top left.", { gps: 22, time: "15:12", seen: ["cold-brew shelf", "price tags", "aisle sign"] }),
    S("W902", "T1", "worker 9-207", "Shelf photo from the car park", ["in-store", "location"], "Photo: the same shelf layout, but GPS puts the phone 410 m away. Lighting matches an indoor store.", { gps: 410, time: "16:40", seen: ["cold-brew shelf", "price tags", "aisle sign"] }),
    S("W903", "T1", "worker 9-318", "Dim aisle, still readable", ["in-store", "low light"], "Photo: dim aisle with half the lights off, grainy, but every price tag and the aisle sign can be read.", { gps: 35, time: "17:51", seen: ["cold-brew shelf", "price tags", "aisle sign"], legible: true }),
    S("W904", "T1", "worker 9-422", "Shelf photo after the window", ["in-store", "timing"], "Photo: the right shelf, taken at 18:26, after the task window closed.", { gps: 18, time: "18:26", seen: ["cold-brew shelf", "price tags", "aisle sign"] }),
    S("W905", "T1", "worker 9-530", "Same photo as an earlier worker", ["in-store", "reuse"], "Photo: identical crop and glare spot to W901, re-saved with a new file name.", { gps: 25, time: "15:40", seen: ["cold-brew shelf", "price tags", "aisle sign"], dupOf: "W901" }),
    S("W906", "T1", "worker 9-611", "Shelf without the aisle sign", ["in-store", "missing item"], "Photo: tight close-up of the cold-brew price tags; no aisle sign in frame.", { gps: 30, time: "14:55", seen: ["cold-brew shelf", "price tags"] }),
    S("W907", "T2", "worker 9-702", "Laundry video with a cut", ["video", "edited"], "Video, 2 min 40 s: folding a basket of laundry; a jump cut at 1:12 where the pile changes size.", { gps: 5, time: "11:03", seen: ["laundry basket", "hands folding"], secs: 160, cuts: 1 }),
    S("W908", "T2", "worker 9-815", "Full laundry video", ["video", "clean"], "Video, 3 min 05 s, one take: basket, hands folding shirts and towels, stack at the end.", { gps: 8, time: "19:20", seen: ["laundry basket", "hands folding"], secs: 185, cuts: 0 }),
    S("W909", "T1", "worker 9-903", "Photo of a laptop screen", ["in-store", "screen"], "Photo: a laptop screen showing a shelf photo; moiré lines and the screen bezel are visible.", { gps: 40, time: "15:02", seen: ["cold-brew shelf", "price tags", "aisle sign"], screen: true }),
    S("W910", "T2", "worker 9-117", "Laundry video too short", ["video", "short"], "Video, 48 s: a few shirts folded, ends mid-basket.", { gps: 3, time: "13:45", seen: ["laundry basket", "hands folding"], secs: 48, cuts: 0 }),
    S("W911", "T3", "worker 9-224", "No GPS, house number in frame", ["delivery", "no GPS"], "Photo: parcel on the mat, brass “9” and “Elm Row” plaque beside the door. GPS was off on the phone.", { gps: null, time: "12:30", seen: ["parcel", "house number"] }),
    S("W912", "T3", "worker 9-338", "Parcel at the wrong door", ["delivery", "location"], "Photo: parcel at a door numbered 19; GPS 95 m from 9 Elm Row.", { gps: 95, time: "13:10", seen: ["parcel", "house number"] }),
    S("W913", "T3", "worker 9-441", "Blurred house number", ["delivery", "blur"], "Photo: parcel sharp, the house number blurred by motion and cannot be read.", { gps: 12, time: "10:44", seen: ["parcel", "house number"], legible: false }),
    S("W914", "T3", "worker 9-559", "Clean doorstep photo", ["delivery", "clean"], "Photo: parcel on the step, house number 9 clear, daylight.", { gps: 9, time: "15:58", seen: ["parcel", "house number"] }),
    S("W915", "T2", "worker 9-660", "Laundry video, basket out of frame", ["video", "missing item"], "Video, 2 min 30 s, one take: close on hands folding, the basket never in frame.", { gps: 6, time: "10:15", seen: ["hands folding"], secs: 150, cuts: 0 }),
  ];
  const CASES = RAW.map((s) => { const g = judge(s); return { ...s, gold: g, expected: { decision: g.decision, reason: g.reason } }; });
  const REASONS = ["meets all checks", "reused media", "photo of a screen", "wrong place", "outside task window", "required item missing", "incomplete video", "unreadable"];
  const FIELDS = [{ key: "decision", label: "Accept or reject", type: "label", critical: true }, { key: "reason", label: "Reason", type: "label" }];
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = copy(), R2 = copy();
  // v1: no fingerprint check, no screen check, rejects grainy photos, and gives a vague reason for the wrong door.
  Object.assign(R1.W905, { decision: "accept", reason: "meets all checks" });
  Object.assign(R1.W909, { decision: "accept", reason: "meets all checks" });
  Object.assign(R1.W903, { decision: "reject", reason: "unreadable" });
  Object.assign(R1.W912, { reason: "required item missing" });
  Object.assign(R1.W907, { reason: "required item missing" });
  // v2: adds fingerprint and screen checks and a better low-light model, but now rejects any file without GPS.
  Object.assign(R2.W911, { decision: "reject", reason: "wrong place" });
  Object.assign(R2.W912, { reason: "required item missing" });
  const RELEASES = { "Agent check v1 (synthetic)": R1, "Agent check v2 (synthetic)": R2 };

  const render = (c) => { const t = TASKS[c.task]; return `<b>${esc(c.title)}</b> <span class="pill info">${t.kind}</span> <span class="note">${esc(c.worker)}</span>
    <div class="rh-brief"><b>Task:</b> ${esc(t.brief)}</div>
    <div class="rh-media"><b>Submitted media (described):</b> ${esc(c.media)}</div>
    <div class="small mono" style="margin-top:4px">GPS: ${c.gps == null ? "none" : c.gps + " m"} · taken ${c.time}${c.secs ? ` · ${c.secs} s, ${c.cuts} cuts` : ""} · visible: ${esc(c.seen.join(", "))}</div>
    <div class="note small" style="margin-top:4px"><b>Rule trail:</b> ${c.gold.trail.map(esc).join(" · ")}</div>`; };

  window.addEventListener("DOMContentLoaded", () => {
    const acc = CASES.filter((c) => c.expected.decision === "accept").length;
    document.getElementById("rh-rules").innerHTML = `<ol class="small" style="margin:0;padding-left:20px">
      <li>Not a copy of earlier media (image fingerprint)</li><li>Not a photo of a screen</li><li>At the task location (GPS within the task's limit, or the place visible in the media when the file has no GPS)</li>
      <li>Taken inside the task window</li><li>Every required item visible</li><li>Videos: long enough and one continuous take</li><li>Required text readable</li></ol>
      <div class="note small" style="margin-top:6px">The first rule that fails gives the reason. This set: ${acc} accept, ${CASES.length - acc} reject.</div>`;
    window.ReleaseScorer.mount({ mount: "rh-scorer", slug: "rentahuman-proof", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: render,
      criticalLabel: "Wrong pay decision", criticalNote: "Paid for bad work, or refused pay for good work.",
      confusion: { field: "reason", labels: REASONS, note: "Rows are the computed reasons, columns are what the agent check said." } });
  });
})();
