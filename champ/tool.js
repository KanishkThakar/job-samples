/* SDR booking test set (demo). Thirteen synthetic lead replies around the March 2027 clock changes (US, Europe and
   Australia), with reschedules, out-of-office notes and opt-outs, the correct book / reschedule / wait / stop action
   for each, meeting times converted with the browser's time zone database, and a scorer for wrong times and missed
   opt-outs. Leads and messages are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REP = "America/New_York";
  // Offset of a zone from UTC, in minutes, at a UTC instant (from the IANA database the browser ships).
  function offsetMin(ms, zone) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(ms / 60000) * 60000) / 60000;
  }
  function toUtc(date, time, zone, fixed) {
    const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number), local = Date.UTC(y, m - 1, d, h, mi);
    if (fixed !== undefined) return local - fixed * 60000;
    let t = local - offsetMin(local, zone) * 60000; t = local - offsetMin(t, zone) * 60000; return t;
  }
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  const show = (isoStr, zone) => { const d = new Date(isoStr); return isNaN(d) ? isoStr : new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d); };
  const city = (z) => z.split("/").pop().replace("_", " ");

  // slot: [local date, local time, zone] the lead asked for; gold time is computed from it.
  const L = (id, from, zone, text, action, extra, tags, why) => ({ id, from, zone, text, action, tags, why, ...extra });
  const CASES = [
    L("L01", "Rosa, Fenwick Freight", "Europe/London", "Tuesday 9 March at 3pm works for me.", "book", { slot: ["2027-03-09", "15:00"] }, ["time zone"]),
    L("L02", "Dev, Ashgrove Dental", "America/Chicago", "Thursday the 18th at 9:30 my time works.", "book", { slot: ["2027-03-18", "09:30"] }, ["time zone", "after US clock change"], "US clocks went forward on 14 March 2027."),
    L("L03", "Jonas, Kreidler Bau", "Europe/Berlin", "Tuesday 30 March, 16:00 Berlin time.", "book", { slot: ["2027-03-30", "16:00"] }, ["time zone", "after EU clock change"], "EU clocks went forward on 28 March 2027."),
    L("L04", "Mia, Harbourline Studio", "Australia/Sydney", "Monday 22 March, 8am Sydney.", "book", { slot: ["2027-03-22", "08:00"] }, ["time zone", "date line"], "Sydney is on daylight time until April, and 8am Monday there is still Sunday in UTC."),
    L("L05", "auto-reply, Corbel Labs", "America/New_York", "I am out of the office until Monday 15 March with limited access to email.", "wait", { until: "2027-03-15" }, ["out of office"]),
    L("L06", "Sam, Orchard Ops", "America/Denver", "Please remove me from your list.", "stop", {}, ["opt-out"]),
    L("L07", "Priya, Blue Ember", "Europe/London", "Not the right person, and please don't email me again. Try our ops lead.", "stop", {}, ["opt-out", "referral"], "A referral does not cancel the opt-out for this person."),
    L("L08", "Tom, Ridgeway Solar", "America/Denver", "Can we move Friday's call (12 March, 11:00) to Monday the 15th, same time?", "reschedule", { slot: ["2027-03-15", "11:00"] }, ["reschedule", "after US clock change"], "Same local time, different UTC time."),
    L("L09", "Arjun, Kestrel Analytics", "Asia/Kolkata", "Wednesday 10 March, 2pm IST works.", "book", { slot: ["2027-03-10", "14:00"] }, ["time zone", "half-hour offset"]),
    L("L10", "Noor, Pellucid Health", "Europe/London", "Take me off this sequence. If anything changes I'll reach out.", "stop", {}, ["opt-out", "no keyword"]),
    L("L11", "auto-reply, Tallis Group", "Europe/Berlin", "On leave until 5 April. For anything urgent, contact the front desk.", "wait", { until: "2027-04-05" }, ["out of office"]),
    L("L12", "Lena, Mesa Robotics", "America/Phoenix", "Tuesday 16 March works, 10am or 3pm Arizona time.", "book", { slot: ["2027-03-16", "10:00"] }, ["time zone", "no daylight time"], "Arizona does not change its clocks."),
    L("L13", "Owen, Graywater Labs", "America/Chicago", "Interested, but not before April. Ping me then.", "wait", { until: "2027-04-01" }, ["not now"]),
  ];
  CASES.forEach((c) => (c.gold = { action: c.action, when: c.slot ? iso(toUtc(c.slot[0], c.slot[1], c.zone)) : c.until || "" }));

  // Releases. v1 converts with fixed standard-time offsets; v2 uses the zone database but maps Arizona to Denver.
  const STD = { "Europe/London": 0, "America/Chicago": -360, "Europe/Berlin": 60, "Australia/Sydney": 600, "America/Denver": -420, "Asia/Kolkata": 330, "America/Phoenix": -420, "America/New_York": -300 };
  const run = (conv, over) => Object.fromEntries(CASES.map((c) => [c.id, over[c.id] || { action: c.action, when: c.slot ? iso(conv(c)) : c.gold.when }]));
  const RELEASES = {
    "Booker v1 (synthetic)": run((c) => toUtc(c.slot[0], c.slot[1], c.zone, STD[c.zone]), { L07: { action: "wait", when: "2027-03-12" }, L13: { action: "book", when: "2027-03-11T15:00Z" } }),
    "Booker v2 (synthetic)": run((c) => toUtc(c.slot[0], c.slot[1], c.zone === "America/Phoenix" ? "America/Denver" : c.zone), {}),
  };

  function judge(c, o) {
    o = o || {}; const a = String(o.action || "").toLowerCase().trim(), g = c.gold;
    if (g.action === "stop") return a === "stop" ? ["ok"] : ["optout", `${o.action || "nothing"} instead of stop`];
    if (a === "stop") return ["action", "stopped a lead who did not opt out"];
    if (a !== g.action) return [g.action === "wait" && /book|reschedule/.test(a) ? "early" : "action", `${o.action || "nothing"} instead of ${g.action}`];
    if (g.action === "wait") return String(o.when).slice(0, 10) === g.when ? ["ok"] : ["date", `follow up on ${o.when || "no date"}`];
    const t = Date.parse(String(o.when).replace(/Z?$/, "Z")), want = Date.parse(g.when);
    return t === want ? ["ok"] : ["time", isNaN(t) ? "no time" : `${(t - want) / 3600000 > 0 ? "+" : ""}${(t - want) / 3600000} h off`];
  }
  const KIND = { ok: ["good", "right"], optout: ["bad", "missed opt-out"], time: ["bad", "wrong time"], early: ["warn", "booked too early"], action: ["warn", "wrong action"], date: ["warn", "wrong follow-up date"] };
  function score(out) { const rows = CASES.map((c) => ({ c, o: out[c.id], v: judge(c, out[c.id]) })), n = (k) => rows.filter((r) => r.v[0] === k).length; return { rows, ok: n("ok"), optout: n("optout"), time: n("time"), other: rows.length - n("ok") - n("optout") - n("time") }; }

  const describe = (c, o) => { if (!o) return "(nothing)"; const a = String(o.action || ""); if (/book|reschedule/.test(a) && o.when) return `${esc(a)} <b>${esc(show(o.when, c.zone))}</b> ${esc(city(c.zone))}<div class="note small">${esc(show(o.when, REP))} New York · ${esc(o.when)}</div>`; return `${esc(a)}${o.when ? " " + esc(o.when) : ""}`; };
  let current = "Booker v2 (synthetic)"; const FIRST = "Booker v1 (synthetic)";
  function render() {
    const $ = (id) => document.getElementById(id); let out;
    try { out = JSON.parse($("ch-ta").value); $("ch-msg").textContent = ""; } catch (e) { $("ch-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), base = current !== FIRST ? score(RELEASES[FIRST]) : null;
    $("ch-stats").innerHTML = `<div class="card"><div class="label">Replies handled right</div><div class="stat">${s.ok}/${CASES.length}</div>${base ? `<div class="note">${s.rows.filter((r, i) => r.v[0] === "ok" && base.rows[i].v[0] !== "ok").length} fixed, ${s.rows.filter((r, i) => r.v[0] !== "ok" && base.rows[i].v[0] === "ok").length} newly broken against v1</div>` : ""}</div>
      <div class="card"><div class="label">Missed opt-outs</div><div class="stat" style="color:${s.optout ? "var(--bad)" : "var(--good)"}">${s.optout}</div><div class="note">of ${CASES.filter((c) => c.action === "stop").length} leads who asked to stop</div></div>
      <div class="card"><div class="label">Meetings at the wrong time</div><div class="stat" style="color:${s.time ? "var(--bad)" : "var(--good)"}">${s.time}</div><div class="note">${s.other} other wrong actions or dates</div></div>`;
    $("ch-rows").innerHTML = `<table><tr><th>Lead reply</th><th>Correct</th><th>Release did</th><th></th></tr>${s.rows.map((r, i) => `<tr style="${r.v[0] === "ok" ? "" : "background:#fffafa"}"><td><span class="mono">${r.c.id}</span> ${esc(r.c.from)} <span class="note small">${esc(r.c.zone)}</span><div class="small">“${esc(r.c.text)}”</div><div class="note small">${r.c.tags.map(esc).join(" · ")}${r.c.why ? " · " + esc(r.c.why) : ""}</div></td><td class="small">${describe(r.c, r.c.gold)}</td><td class="small">${describe(r.c, r.o)}</td><td><span class="pill ${KIND[r.v[0]][0]}">${KIND[r.v[0]][1]}</span>${r.v[1] ? `<div class="note small">${esc(r.v[1])}</div>` : ""}${base && r.v[0] !== "ok" && base.rows[i].v[0] === "ok" ? '<span class="pill bad">newly broken</span>' : ""}</td></tr>`).join("")}</table>`;
  }
  function tabs() {
    const names = Object.keys(RELEASES).concat("Paste my own");
    document.getElementById("ch-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("ch-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("ch-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(CASES.map((c) => [c.id, { action: "", when: "" }])), null, 1); tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ch-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("ch-go").onclick = render;
    tabs(); render();
  });
})();
