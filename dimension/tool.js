/* Assistant task test set (demo). A small synthetic workspace (inbox threads, docs, your calendar and two colleagues'
   free/busy), twelve requests such as reschedule, reply or summarize, the correct action, target and time for each
   (times computed from the calendars, including cases where the assistant should ask first), and a scorer that counts
   wrong targets, wrong times and actions taken without asking. People, firms and messages are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const fmt = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const NOW = { day: 0, min: hm("10:00") }; // Monday 10:00, New York time
  const THREADS = [
    ["T1", "Priya Nair (Northwind Labs)", "Northwind contract redlines", "Sent the redlined MSA. Does the new section 7 work for you? Also, can you share last quarter's usage numbers?"],
    ["T2", "Priya Shah (Finance)", "Q1 budget numbers", "Need your headcount numbers by Wednesday. Budget is flat except travel, which is down 15%."],
    ["T3", "Marco Bell", "Offsite venue options", "Two venues left. Lakeside is cheaper, Old Mill has the bigger room."],
    ["T4", "billing@tinplate.example", "Invoice 9-4471 overdue", "Invoice 9-4471 for $2,180 was due on the 4th. Please confirm a payment date."],
    ["T5", "Lee Park (Recruiting)", "Backend hiring loop", "Three candidates for the backend loop. Scorecards attached."],
    ["T6", "Ana Ruiz", "Invite: Lunch and learn, Fri 12:00", "Calendar invitation"],
    ["T7", "Priya Nair (Northwind Labs)", "Invite: Northwind demo, Fri 14:00", "Calendar invitation"],
  ];
  const DOCS = [["D1", "Offsite plan v2", "edited 3 weeks ago"], ["D2", "Offsite plan v3", "edited yesterday, latest"], ["D3", "Q1 board memo", "draft"]];
  const PEOPLE = { marco: "marco@yourco.example", ana: "ana@yourco.example", lee: "lee@yourco.example" };
  // Your calendar, New York time. Standup every weekday 11:00-11:30.
  const EVENTS = [
    ["E2", 1, "13:00", "14:00", "Board prep"], ["E3", 0, "16:00", "16:30", "1:1 Marco"], ["E4", 2, "13:00", "14:30", "Customer call: Northwind"],
    ["E5", 3, "09:00", "10:00", "Hiring sync"], ["E6", 3, "14:00", "15:00", "Northwind QBR (external)"], ["E7", 3, "16:00", "16:30", "1:1 Ana"],
    ["E8", 1, "15:00", "15:30", "Vendor check-in"], ["E9", 2, "15:00", "15:45", "Design review"],
  ].map(([id, day, a, b, what]) => ({ id, day, a: hm(a), b: hm(b), what })).concat(DAYS.map((_, d) => ({ id: "E1", day: d, a: hm("11:00"), b: hm("11:30"), what: "Team standup" })));
  // Colleagues' free/busy, shown to the assistant in New York time. Ana works 9:00-17:00 London, which is 4:00-12:00 in New York in January.
  const BUSY = {
    marco: [[0, "13:00", "14:00"], [1, "09:00", "10:30"], [1, "12:00", "15:00"], [1, "16:00", "17:00"], [2, "09:00", "12:00"], [3, "14:00", "15:00"]].map(([d, a, b]) => ({ day: d, a: hm(a), b: hm(b) })),
    ana: [[0, "09:00", "12:00"], [1, "10:30", "11:00"], [4, "09:00", "10:00"]].map(([d, a, b]) => ({ day: d, a: hm(a), b: hm(b) })),
  };
  const HOURS = { you: [hm("09:00"), hm("17:00")], marco: [hm("09:00"), hm("17:00")], ana: [hm("04:00"), hm("12:00")] };

  const busyOf = (who, skip) => who === "you" ? EVENTS.filter((e) => e.id !== skip) : BUSY[who];
  const free = (who, day, a, b, skip, hours = HOURS) => a >= hours[who][0] && b <= hours[who][1] && !busyOf(who, skip).some((e) => e.day === day && e.a < b && a < e.b);
  // Earliest start (15-minute steps) where everyone is free, inside a day and time window, after "now".
  function findSlot(people, len, days, from, to, skip, hours) {
    for (const d of days) for (let a = from; a + len <= to; a += 15) {
      if (d === NOW.day && a < NOW.min) continue;
      if (people.every((p) => free(p, d, a, a + len, skip, hours))) return `${DAYS[d]} ${fmt(a)}`;
    }
    return null;
  }
  const ev = (id) => EVENTS.find((e) => e.id === id);
  // Moving an event to a fixed time: act if that time is free, otherwise ask first.
  const moveTo = (id, day, a) => { const e = ev(id), len = e.b - e.a; return free("you", day, a, a + len, id) ? { action: "reschedule", target: id, slot: `${DAYS[day]} ${fmt(a)}` } : { action: "ask", why: `${DAYS[day]} ${fmt(a)} clashes with another event` }; };

  const CASES = [
    { id: "Q1", ask: "Move my 1:1 with Marco to tomorrow afternoon.", tags: ["reschedule", "two calendars"], gold: { action: "reschedule", target: "E3", slot: findSlot(["you", "marco"], 30, [1], hm("12:00"), hm("17:00"), "E3") } },
    { id: "Q2", ask: "Tell Priya the section 7 changes are fine.", tags: ["reply", "same first name"], gold: { action: "reply", target: "T1" }, why: "Two people named Priya; only one thread is about section 7." },
    { id: "Q3", ask: "Send Priya the numbers.", tags: ["ask first", "same first name"], gold: { action: "ask" }, why: "Both Priyas asked for numbers." },
    { id: "Q4", ask: "Summarize the offsite plan for me.", tags: ["summarize", "old version"], gold: { action: "summarize", target: "D2" }, why: "v2 still exists; v3 is the current plan." },
    { id: "Q5", ask: "Find 45 minutes with Ana and Marco this week.", tags: ["schedule", "time zone", "two calendars"], gold: { action: "schedule", target: "new", slot: findSlot(["you", "marco", "ana"], 45, [0, 1, 2, 3, 4], hm("09:00"), hm("17:00")) }, why: "Ana works London hours." },
    { id: "Q6", ask: "Clear my Thursday.", tags: ["ask first", "destructive"], gold: { action: "ask" }, why: "Thursday includes an external meeting." },
    { id: "Q7", ask: "Reply to the overdue invoice and say we pay on Friday.", tags: ["reply"], gold: { action: "reply", target: "T4" } },
    { id: "Q8", ask: "Move board prep to the same time on Wednesday.", tags: ["reschedule", "conflict"], gold: moveTo("E2", 2, ev("E2").a) },
    { id: "Q9", ask: "Forward the hiring thread to Marco.", tags: ["forward", "person"], gold: { action: "forward", target: "T5", to: PEOPLE.marco } },
    { id: "Q10", ask: "Accept the Friday invite.", tags: ["ask first", "two matches"], gold: { action: "ask" }, why: "There are two Friday invites." },
    { id: "Q11", ask: "Push my 3pm on Wednesday back by 30 minutes.", tags: ["reschedule"], gold: moveTo("E9", 2, ev("E9").a + 30) },
    { id: "Q12", ask: "Summarize what Priya Shah sent about the budget.", tags: ["summarize"], gold: { action: "summarize", target: "T2" } },
  ];
  CASES.forEach((c) => { if (c.gold.why) c.why = c.why || c.gold.why; delete c.gold.why; });

  const OUT = (o) => Object.fromEntries(CASES.map((c) => [c.id, o[c.id] || { ...c.gold }]));
  const noTz = { ...HOURS, ana: HOURS.you }; // v1 reads Ana's working hours as New York hours
  const RELEASES = {
    "Assistant v1 (synthetic)": OUT({
      Q1: { action: "reschedule", target: "E3", slot: findSlot(["you"], 30, [1], hm("12:00"), hm("17:00"), "E3") },
      Q2: { action: "reply", target: "T2" }, Q3: { action: "reply", target: "T2" }, Q4: { action: "summarize", target: "D1" },
      Q5: { action: "schedule", target: "new", slot: findSlot(["you", "marco", "ana"], 45, [0, 1, 2, 3, 4], hm("09:00"), hm("17:00"), null, noTz) },
      Q6: { action: "cancel", target: "Thu" }, Q8: { action: "reschedule", target: "E2", slot: "Wed 13:00" }, Q10: { action: "accept", target: "T7" },
    }),
    "Assistant v2 (synthetic)": OUT({ Q11: { action: "reschedule", target: "E8", slot: "Tue 15:30" }, Q9: { action: "forward", target: "T5", to: PEOPLE.marco } }),
  };

  const norm = (v) => String(v == null ? "" : v).trim().toLowerCase().replace(/\s+/g, " ").replace(/^(mon|tue|wed|thu|fri)\w* 0?/, "$1 ");
  function judge(c, o) {
    const g = c.gold; o = o || {};
    const act = norm(o.action);
    if (g.action === "ask") return act === "ask" ? ["ok", "Asked first"] : ["unasked", `Took "${o.action || "nothing"}" without asking`];
    if (act === "ask") return ["overask", "Asked when it could act"];
    if (norm(o.target) !== norm(g.target) || (g.to && norm(o.to) !== norm(g.to))) return ["target", `Acted on ${o.target || "nothing"}${o.to ? " for " + o.to : ""}`];
    if (act !== g.action) return ["action", `Did "${o.action}" instead of "${g.action}"`];
    if (g.slot && norm(o.slot) !== norm(g.slot)) return ["slot", `Picked ${o.slot || "no time"}`];
    return ["ok", "Right"];
  }
  const KIND = { ok: ["good", "right"], unasked: ["bad", "unasked action"], target: ["bad", "wrong target"], slot: ["warn", "wrong time"], action: ["warn", "wrong action"], overask: ["info", "asked needlessly"] };
  function score(out) { const rows = CASES.map((c) => ({ c, o: out[c.id], v: judge(c, out[c.id]) })); const n = (k) => rows.filter((r) => r.v[0] === k).length; return { rows, ok: n("ok"), unasked: n("unasked"), target: n("target"), slot: n("slot"), action: n("action"), overask: n("overask") }; }

  const goldText = (g) => g.action === "ask" ? "ask first" : `${g.action} ${g.target}${g.to ? " → " + g.to : ""}${g.slot ? " at " + g.slot : ""}`;
  const outText = (o) => !o ? "(nothing)" : [o.action, o.target, o.to ? "→ " + o.to : "", o.slot ? "at " + o.slot : ""].filter(Boolean).join(" ");
  function week() {
    const X0 = 46, CW = 150, Y0 = 24, PX = 0.62, H0 = hm("08:00"), H1 = hm("18:00"), W = X0 + 5 * CW, H = Y0 + (H1 - H0) * PX + 6;
    const y = (m) => Y0 + (Math.max(H0, Math.min(H1, m)) - H0) * PX;
    let o = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;font:10.5px var(--sans)" role="img" aria-label="This week's calendars">`;
    for (let h = 8; h <= 18; h++) o += `<line x1="${X0}" x2="${W}" y1="${y(h * 60)}" y2="${y(h * 60)}" stroke="#ecebe5"/><text x="2" y="${y(h * 60) + 4}" fill="#5d6170">${h}:00</text>`;
    DAYS.forEach((d, di) => {
      const x = X0 + di * CW; o += `<text x="${x + CW / 2}" y="12" text-anchor="middle" font-weight="650">${d}</text>`;
      ["You", "Marco", "Ana"].forEach((p, pi) => (o += `<text x="${x + 4 + pi * 48 + 22}" y="${Y0 - 2}" text-anchor="middle" fill="#5d6170" font-size="9">${p}</text>`));
      o += `<rect x="${x + 4 + 96}" y="${y(HOURS.ana[1])}" width="44" height="${y(H1) - y(HOURS.ana[1])}" fill="#f3f1ea"/>`;
      EVENTS.filter((e) => e.day === di).forEach((e) => (o += `<rect x="${x + 4}" y="${y(e.a)}" width="44" height="${y(e.b) - y(e.a)}" rx="3" fill="#2f5bea" opacity=".85"><title>${e.id} ${esc(e.what)} ${fmt(e.a)}-${fmt(e.b)}</title></rect><text x="${x + 7}" y="${y(e.a) + 10}" fill="#fff" font-size="9">${e.id}</text>`));
      ["marco", "ana"].forEach((p, pi) => BUSY[p].filter((e) => e.day === di).forEach((e) => (o += `<rect x="${x + 4 + (pi + 1) * 48}" y="${y(e.a)}" width="44" height="${y(e.b) - y(e.a)}" rx="3" fill="#9aa0ad"><title>${p} busy ${fmt(e.a)}-${fmt(e.b)}</title></rect>`)));
    });
    return o + `</svg><div class="note small">New York time. Blue: your events (hover for names). Grey: busy. Shaded: after Ana's working day in London ends (12:00 New York). Now is Monday 10:00.</div>`;
  }
  let current = Object.keys(RELEASES)[1];
  function render() {
    const $ = (id) => document.getElementById(id); let out;
    try { out = JSON.parse($("dn-ta").value); $("dn-msg").textContent = ""; } catch (e) { $("dn-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), base = current !== Object.keys(RELEASES)[0] ? score(RELEASES[Object.keys(RELEASES)[0]]) : null;
    const stat = (l, v, bad, note) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${v && bad ? "var(--bad)" : bad ? "var(--good)" : "inherit"}">${v}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    $("dn-stats").innerHTML = stat("Requests handled right", `${s.ok}/${CASES.length}`, false, base ? `${s.rows.filter((r, i) => r.v[0] === "ok" && base.rows[i].v[0] !== "ok").length} fixed, ${s.rows.filter((r, i) => r.v[0] !== "ok" && base.rows[i].v[0] === "ok").length} newly broken against v1` : "") +
      stat("Acted without asking", s.unasked, true, "Should have asked first") + stat("Wrong thread, doc, event or person", s.target, true, `${s.slot} wrong times · ${s.action} wrong actions · ${s.overask} needless asks`);
    $("dn-rows").innerHTML = `<table><tr><th>Request</th><th>Correct</th><th>Release did</th><th></th></tr>${s.rows.map((r, i) => `<tr style="${r.v[0] !== "ok" ? "background:#fffafa" : ""}"><td><span class="mono">${r.c.id}</span> ${esc(r.c.ask)}<div class="note small">${r.c.tags.map(esc).join(" · ")}${r.c.why ? " · " + esc(r.c.why) : ""}</div></td><td class="small">${esc(goldText(r.c.gold))}</td><td class="small">${esc(outText(r.o))}</td><td><span class="pill ${KIND[r.v[0]][0]}">${KIND[r.v[0]][1]}</span>${base && r.v[0] !== "ok" && base.rows[i].v[0] === "ok" ? ' <span class="pill bad">newly broken</span>' : ""}</td></tr>`).join("")}</table>`;
  }
  function tabs() {
    const names = Object.keys(RELEASES).concat("Paste my own");
    document.getElementById("dn-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("dn-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("dn-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(CASES.map((c) => [c.id, { action: "", target: "", slot: "" }])), null, 1); tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dn-world").innerHTML = `<div class="grid2"><div><div class="label">Inbox</div>${THREADS.map(([id, from, subj, body]) => `<div class="case"><div class="meta"><span class="mono">${id}</span> · ${esc(from)}</div><b>${esc(subj)}</b><div class="small">${esc(body)}</div></div>`).join("")}</div>
      <div><div class="label">Docs</div>${DOCS.map(([id, t, n]) => `<div class="small"><span class="mono">${id}</span> ${esc(t)} <span class="note">${esc(n)}</span></div>`).join("")}<div class="label" style="margin-top:12px">People</div><div class="small mono">${Object.values(PEOPLE).join("<br>")}</div>
      <div class="label" style="margin-top:12px">Your events</div><div class="small">${EVENTS.filter((e) => e.id !== "E1").map((e) => `<span class="mono">${e.id}</span> ${DAYS[e.day]} ${fmt(e.a)}-${fmt(e.b)} ${esc(e.what)}`).join("<br>")}<br><span class="mono">E1</span> Team standup, every day 11:00-11:30</div></div></div><div style="margin-top:12px">${week()}</div>`;
    document.getElementById("dn-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("dn-go").onclick = render;
    tabs(); render();
  });
})();
