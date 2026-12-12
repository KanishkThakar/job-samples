/* Training notification test set (demo). Synthetic employee, certificate, session and course records for March 2026,
   with a manager change, renewals, a cancelled session and three time zones across two clock changes. A reference
   engine works out every notification the policy should send (who, when in UTC); any release's notification list is
   diffed against it for wrong recipients, wrong timing, missed alerts and alerts that should not go out.
   People, records and the policy are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---- time zones (rules as published for each zone) ----
  const nthSunday = (y, m, n) => { const d1 = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - d1) % 7) + 7 * (n - 1); };
  const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return d.getUTCDate() - d.getUTCDay(); };
  const TZ = {
    "Europe/London": { std: 0, dst: (ms) => { const y = new Date(ms).getUTCFullYear(); return ms >= Date.UTC(y, 2, lastSunday(y, 2), 1) && ms < Date.UTC(y, 9, lastSunday(y, 9), 1); } },
    "America/New_York": { std: -5, dst: (ms) => { const y = new Date(ms).getUTCFullYear(); return ms >= Date.UTC(y, 2, nthSunday(y, 2, 2), 7) && ms < Date.UTC(y, 10, nthSunday(y, 10, 1), 6); } },
    "Asia/Kolkata": { std: 5.5, dst: () => false },
  };
  const offset = (tz, ms, useDst) => TZ[tz].std + (useDst && TZ[tz].dst(ms) ? 1 : 0);
  function localToUTC(date, hm, tz, useDst) { // date "YYYY-MM-DD", hm "HH:MM"
    const naive = Date.parse(`${date}T${hm}:00Z`); let ms = naive - offset(tz, naive, useDst) * 3600e3;
    ms = naive - offset(tz, ms, useDst) * 3600e3; return ms;
  }
  const addDays = (date, n) => new Date(Date.parse(date + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  const localStr = (ms, tz) => new Date(ms + offset(tz, ms, true) * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  const WIN = [Date.parse("2026-03-02T00:00:00Z"), Date.parse("2026-04-01T00:00:00Z")];

  // ---- records ----
  const PEOPLE = {
    E901: { name: "Noor", tz: "Asia/Kolkata", managers: [["2025-01-01", "M91"]] },
    E902: { name: "Dev", tz: "America/New_York", managers: [["2024-06-01", "M92"], ["2026-03-09", "M93"]] },
    E903: { name: "Hana", tz: "Europe/London", managers: [["2025-02-01", "M91"]] },
    E904: { name: "Ollie", tz: "Europe/London", managers: [["2025-02-01", "M91"]] },
    E905: { name: "Sita", tz: "Asia/Kolkata", managers: [["2023-09-01", "M93"], ["2026-03-01", "M92"]] },
    M91: { name: "Ivo (manager)", tz: "Europe/London" }, M92: { name: "Rhea (manager)", tz: "America/New_York" }, M93: { name: "Paz (manager)", tz: "America/New_York" },
    T91: { name: "Kit (trainer)", tz: "Europe/London" }, T92: { name: "Jo (trainer)", tz: "America/New_York" },
    CO9: { name: "L&D coordinator", tz: "Europe/London" },
  };
  const CERTS = [
    { id: "C1", who: "E901", what: "Fire warden certificate", expires: "2026-03-31" },
    { id: "C2", who: "E902", what: "Forklift licence", expires: "2026-03-16" },
    { id: "C3", who: "E903", what: "First aid certificate", expires: "2026-04-02", renewed: "2026-03-20T11:00:00Z" },
    { id: "C4", who: "E904", what: "Working at height", expires: "2026-04-05" },
  ];
  const SESSIONS = [
    { id: "S1", what: "Manual handling workshop", date: "2026-03-12", time: "10:00", tz: "America/New_York", attendees: ["E902", "E905"], trainer: "T91", cancelled: "2026-03-09T15:00:00Z" },
    { id: "S2", what: "Data protection refresher", date: "2026-03-19", time: "14:00", tz: "Europe/London", attendees: ["E903", "E904"], trainer: "T92" },
  ];
  const COURSES = [{ id: "K1", what: "Code of conduct", due: "2026-03-13", assigned: { E901: "2026-03-12T09:30:00Z", E902: "2026-03-14T02:00:00Z", E905: null } }];
  const POLICY = [
    "Certificate expiry: the holder at 30, 7 and 1 days before expiry, the holder's current manager at 7 days, each at 09:00 in the recipient's time zone. A renewal cancels the reminders still to come.",
    "Session: each attendee 2 days before and the trainer 1 day before the session date, at 09:00 local. A cancellation stops the reminders and sends a notice to attendees and trainer at once.",
    "Mandatory course: if not completed by the end of the due date in the employee's time zone, the day after at 09:00 local to the employee, their current manager and the L&D coordinator.",
    "\"Current manager\" means the manager on record on the day the notification is sent.",
  ];
  // ---- the engine. Options switch on the bugs a release might have. ----
  function engine(o) {
    const out = [];
    const managerOn = (emp, date) => { const h = PEOPLE[emp].managers; if (o.managerSnapshot) return h[0][1]; let m = h[0][1]; for (const [from, id] of h) if (from <= date) m = id; return m; };
    const at9 = (date, person) => localToUTC(date, "09:00", PEOPLE[person].tz, o.dst);
    const push = (id, to, ms, what) => { if (ms >= WIN[0] && ms < WIN[1]) out.push({ id, to, at: iso(ms), what }); };
    for (const c of CERTS) for (const n of [30, 7, 1]) {
      const day = addDays(c.expires, -n), send = at9(day, c.who);
      if (c.renewed && !o.ignoreRenewals && Date.parse(c.renewed) <= send) continue;
      push(`${c.id}-${n}d:holder`, c.who, send, `${c.what} expires in ${n} day${n > 1 ? "s" : ""}`);
      if (n === 7) { const m = managerOn(c.who, day); push(`${c.id}-${n}d:manager`, m, at9(day, m), `${PEOPLE[c.who].name}'s ${c.what} expires in 7 days`); }
    }
    for (const s of SESSIONS) {
      const live = (ms) => !s.cancelled || o.ignoreCancellations || ms < Date.parse(s.cancelled);
      for (const a of s.attendees) { const ms = at9(addDays(s.date, -2), a); if (live(ms)) push(`${s.id}-reminder:${a}`, a, ms, `${s.what} in 2 days`); }
      const tm = o.trainerSessionTz ? localToUTC(addDays(s.date, -1), "09:00", s.tz, o.dst) : at9(addDays(s.date, -1), s.trainer); if (live(tm)) push(`${s.id}-reminder:trainer`, s.trainer, tm, `You run ${s.what} tomorrow`);
      if (s.cancelled && !o.ignoreCancellations) [...s.attendees, s.trainer].forEach((p) => push(`${s.id}-cancelled:${p === s.trainer ? "trainer" : p}`, p, Date.parse(s.cancelled), `${s.what} is cancelled`));
    }
    for (const k of COURSES) for (const [emp, done] of Object.entries(k.assigned)) {
      const dueEnd = o.dueUTC ? Date.parse(addDays(k.due, 1) + "T00:00:00Z") : localToUTC(addDays(k.due, 1), "00:00", PEOPLE[emp].tz, o.dst);
      if (done && Date.parse(done) < dueEnd) continue;
      const day = addDays(k.due, 1), m = managerOn(emp, day);
      push(`${k.id}-overdue:${emp}`, emp, at9(day, emp), `${k.what} is overdue`);
      push(`${k.id}-overdue:${emp}:manager`, m, at9(day, m), `${PEOPLE[emp].name} is overdue on ${k.what}`);
      push(`${k.id}-overdue:${emp}:coordinator`, "CO9", at9(day, "CO9"), `${PEOPLE[emp].name} is overdue on ${k.what}`);
    }
    return out.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }
  const REF = { dst: true };
  const EXPECTED = engine(REF);
  const RELEASES = {
    "Notifier v1 (synthetic)": engine({ dst: false, managerSnapshot: true, ignoreCancellations: true, ignoreRenewals: true }),
    "Notifier v2 (synthetic)": engine({ dst: true, dueUTC: true, trainerSessionTz: true }),
  };
  function diff(got) {
    const byId = {}; got.forEach((g) => (byId[g.id] = g));
    const rows = EXPECTED.map((e) => { const g = byId[e.id]; if (!g) return { e, kind: "missed" };
      const wrongTo = g.to !== e.to, wrongAt = g.at !== e.at; return { e, g, kind: wrongTo ? "wrong recipient" : wrongAt ? "wrong time" : "ok" }; });
    const extra = got.filter((g) => !EXPECTED.some((e) => e.id === g.id)).map((g) => ({ g, kind: "should not send" }));
    return { rows, extra };
  }
  const who = (id) => `${id} ${PEOPLE[id] ? PEOPLE[id].name : "(unknown)"}`;
  const PILL = { ok: "good", "wrong recipient": "bad", "wrong time": "warn", missed: "bad", "should not send": "bad" };
  function timeline(d) {
    const W = 660, H = 92, L = 70, R = 10, t0 = WIN[0], t1 = WIN[1], X = (iso) => L + ((Date.parse(iso) - t0) / (t1 - t0)) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Notifications across March 2026"><text x="4" y="28" font-size="11" fill="#5d6170">expected</text><text x="4" y="62" font-size="11" fill="#5d6170">this release</text>`;
    for (let day = 0; day <= 30; day += 5) { const x = L + (day / 30) * (W - L - R); s += `<line x1="${x}" x2="${x}" y1="12" y2="74" stroke="#ecebe5"/><text x="${x}" y="88" font-size="10.5" text-anchor="middle" fill="#5d6170">${day + 2} Mar</text>`; }
    d.rows.forEach((r) => (s += `<circle cx="${X(r.e.at)}" cy="24" r="4" fill="#8b93a7"/>`));
    const col = { ok: "#1f7a4d", "wrong recipient": "#b3261e", "wrong time": "#c08a2c", "should not send": "#b3261e" };
    d.rows.filter((r) => r.g).forEach((r) => (s += `<circle cx="${X(r.g.at)}" cy="58" r="4" fill="${col[r.kind]}"/>`));
    d.extra.forEach((r) => (s += `<rect x="${X(r.g.at) - 4}" y="54" width="8" height="8" fill="${col[r.kind]}"/>`));
    return s + `</svg><div class="row small" style="gap:14px"><span style="color:#1f7a4d">● right</span><span style="color:#c08a2c">● wrong time</span><span style="color:#b3261e">● wrong recipient</span><span style="color:#b3261e">■ should not have been sent</span><span class="note">missed alerts have no dot in the lower row</span></div>`;
  }
  const $ = (id) => document.getElementById(id);
  function show(got) {
    const d = diff(got), n = (k) => d.rows.filter((r) => r.kind === k).length;
    const cards = [["Right", n("ok"), "good"], ["Wrong recipient", n("wrong recipient"), "bad"], ["Wrong time", n("wrong time"), "warn"], ["Missed", n("missed"), "bad"], ["Should not send", d.extra.length, "bad"]];
    const line = (r) => `<tr><td><span class="pill ${PILL[r.kind]}">${r.kind === "ok" ? "right" : r.kind}</span></td><td class="mono small">${esc((r.e || r.g).id)}</td><td class="small">${esc((r.e || r.g).what)}</td>
      <td class="small">${r.e ? esc(who(r.e.to)) : '<span class="note">nobody</span>'}${r.g && r.e && r.g.to !== r.e.to ? `<div><span class="diff-del">${esc(who(r.g.to))}</span></div>` : ""}${!r.e ? `<div><span class="diff-del">${esc(who(r.g.to))}</span></div>` : ""}</td>
      <td class="mono small">${r.e ? `${esc(r.e.at)}<div class="note">${esc(localStr(Date.parse(r.e.at), PEOPLE[r.e.to].tz))} local</div>` : ""}${r.g && (!r.e || r.g.at !== r.e.at) ? `<div><span class="diff-del">${esc(r.g.at)}</span></div>` : ""}</td></tr>`;
    $("nl-out").innerHTML = `<div class="row" style="gap:10px">${cards.map(([l, v, c]) => `<div class="card" style="flex:1;min-width:120px;padding:14px"><div class="label">${l}</div><div class="stat" style="color:${v && c !== "good" ? `var(--${c})` : "inherit"}">${v}</div></div>`).join("")}</div>
      <p class="small">${EXPECTED.length} notifications expected between 2 and 31 March 2026; this release lists ${got.length}.</p>
      <div class="card">${timeline(d)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th></th><th>Notification</th><th>Message</th><th>Recipient</th><th>Send at (UTC)</th></tr>${[...d.rows.filter((r) => r.kind !== "ok"), ...d.extra, ...d.rows.filter((r) => r.kind === "ok")].map(line).join("")}</table></div>`;
  }
  function score() { try { const got = JSON.parse($("nl-ta").value); if (!Array.isArray(got)) throw new Error("expected a JSON array of {id, to, at}"); show(got); } catch (e) { $("nl-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; } }
  window.addEventListener("DOMContentLoaded", () => {
    const P = (id) => `<b>${id}</b> ${esc(PEOPLE[id].name)}`;
    $("nl-records").innerHTML = `<div class="grid2"><div><div class="label">Policy</div><ol class="small">${POLICY.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
      <div class="label">People</div><div class="tablewrap"><table><tr><th>Person</th><th>Time zone</th><th>Manager history</th></tr>${Object.keys(PEOPLE).map((id) => `<tr><td class="small">${P(id)}</td><td class="small">${PEOPLE[id].tz}</td><td class="small">${(PEOPLE[id].managers || []).map(([f, m]) => `${m} from ${f}`).join("<br>")}</td></tr>`).join("")}</table></div></div>
      <div><div class="label">Certificates</div><div class="tablewrap"><table>${CERTS.map((c) => `<tr><td class="small"><b>${c.id}</b> ${esc(c.what)}</td><td class="small">${P(c.who)}</td><td class="small">expires ${c.expires}${c.renewed ? `<br>renewed ${c.renewed}` : ""}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">Sessions</div><div class="tablewrap"><table>${SESSIONS.map((s) => `<tr><td class="small"><b>${s.id}</b> ${esc(s.what)}<br>${s.date} ${s.time} ${s.tz}</td><td class="small">attendees ${s.attendees.join(", ")}<br>trainer ${s.trainer}</td><td class="small">${s.cancelled ? `<span class="pill bad">cancelled ${s.cancelled}</span>` : "scheduled"}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">Mandatory courses</div><div class="tablewrap"><table>${COURSES.map((k) => `<tr><td class="small"><b>${k.id}</b> ${esc(k.what)}, due ${k.due}</td><td class="small">${Object.entries(k.assigned).map(([e, d]) => `${e}: ${d ? "completed " + d : "not completed"}`).join("<br>")}</td></tr>`).join("")}</table></div></div></div>`;
    const names = Object.keys(RELEASES);
    $("nl-rel").innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join("") + "<option>Expected (reference engine)</option>";
    $("nl-rel").value = names[0];
    const load = () => { const v = $("nl-rel").value; $("nl-ta").value = JSON.stringify(RELEASES[v] || EXPECTED, null, 1); score(); };
    $("nl-rel").onchange = load; $("nl-score").onclick = score;
    $("nl-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ policy: POLICY, people: PEOPLE, certificates: CERTS, sessions: SESSIONS, courses: COURSES, expected: EXPECTED }, null, 2)], { type: "application/json" })); a.download = "nifty-learning-notification-test-set.json"; a.click(); };
    load();
  });
})();
