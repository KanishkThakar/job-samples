/* Student alert test set (demo). Twelve synthetic students over a 60-school-day term: daily 1-5 check-ins and sparse
   staff observations, each built around one pattern (gradual decline, one bad day, sudden change, Monday dips, a hard
   week, check-ins that stop, a student who masks), with the alert window a counselor would expect. Two alert rules run
   on the data and a scorer counts alerts on time, late, missed and raised without reason. No real students: IDs start
   with 9 and every value is generated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 60, WD = ["Mon", "Tue", "Wed", "Thu", "Fri"], dayName = (d) => `wk ${Math.floor(d / 5) + 1} ${WD[d % 5]}`;
  const CONCERN = ["withdrawn", "tearful", "conflict with peer", "head down all lesson", "absent"];
  // Each student: baseline mood, a shift function by day, staff notes, missing check-ins, and the expected alert window.
  const P = (id, label, base, shift, notes, expect, why, opts) => ({ id, label, base, shift, notes, expect, why, ...(opts || {}) });
  const STUDENTS = [
    P("9-101", "Steady", 3.9, () => 0, [[12, "positive"], [41, "positive"]], null, "Control."),
    P("9-102", "Monday dips", 3.8, (d) => (d % 5 === 0 ? -1.3 : 0), [], null, "Low every Monday, fine by Tuesday."),
    P("9-103", "One bad day", 4.0, (d) => (d === 23 ? -3 : 0), [[23, "tearful"]], null, "A single bad day with a staff note, then back to normal."),
    P("9-104", "Hard week, then recovery", 3.9, (d) => (d >= 30 && d <= 33 ? -1.6 : 0), [[31, "head down all lesson"]], null, "Four low days in exam week, then back to normal."),
    P("9-105", "Low but steady from the start", 2.6, () => 0, [], null, "Already low on day 1 and steady; a change alert should not fire on level alone."),
    P("9-106", "Gradual decline from week 4", 4.1, (d) => (d >= 15 ? -Math.min(2.2, (d - 15) * 0.07) : 0), [[38, "withdrawn"]], [15, 35], "Slides about a third of a point a week; the slope is visible by week 7."),
    P("9-107", "Gradual decline from week 2", 3.9, (d) => (d >= 5 ? -Math.min(2.0, (d - 5) * 0.06) : 0), [], [5, 30], "A slow slide that starts early."),
    P("9-108", "Gradual decline from week 7, noisy", 3.7, (d) => (d >= 30 ? -Math.min(1.8, (d - 30) * 0.08) : 0), [[49, "withdrawn"]], [30, 50], "The same kind of slide in noisier check-ins.", { sd: 0.6 }),
    P("9-109", "Sudden change in week 9", 4.0, (d) => (d >= 40 ? -2.0 : 0), [[41, "withdrawn"], [43, "withdrawn"]], [40, 43], "Drops two points overnight and stays down."),
    P("9-110", "Sudden change in week 5", 3.8, (d) => (d >= 20 ? -1.9 : 0), [[22, "conflict with peer"]], [20, 23], "Drops and stays down after a conflict."),
    P("9-111", "Check-ins stop", 3.6, (d) => (d >= 33 ? -0.6 : 0), [[36, "absent"], [37, "absent"], [38, "absent"]], [35, 40], "Stops checking in from week 8; staff mark absences.", { stopAt: 35 }),
    P("9-112", "Masks it: check-ins fine, staff concerned", 3.8, () => 0, [[30, "withdrawn"], [33, "tearful"], [35, "withdrawn"], [38, "head down all lesson"]], [35, 42], "Self-reports stay normal; four staff notes in two weeks."),
  ];
  const DATA = STUDENTS.map((s, i) => {
    const r = rng(9100 + i * 31), sd = s.sd || 0.45, mood = [];
    for (let d = 0; d < DAYS; d++) { const v = Math.round(s.base + s.shift(d) + sd * gauss(r)); mood.push((s.stopAt !== undefined && d >= s.stopAt) || r() < 0.04 ? null : Math.max(1, Math.min(5, v))); }
    return { ...s, mood, notes: s.notes.map(([d, t]) => ({ d, t })) };
  });
  // Alert rules under test. Each returns the first school day it would alert on, or null.
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const RULES = {
    "Alert rule v1: low days (synthetic)": (s) => {
      for (let d = 5; d < DAYS; d++) { const w = s.mood.slice(d - 2, d + 1).filter((v) => v !== null);
        if (s.mood[d] !== null && s.mood[d] <= 1) return d; if (w.length === 3 && mean(w) <= 2.0) return d; }
      return null;
    },
    "Alert rule v2: drift from own baseline (synthetic)": (s) => {
      const first = s.mood.slice(0, 10).filter((v) => v !== null), base = mean(first); let run = 0;
      for (let d = 10; d < DAYS; d++) {
        const last = s.mood.slice(0, d + 1).filter((v) => v !== null).slice(-10);    // the last 10 check-ins, however old
        run = mean(last) <= base - 0.8 ? run + 1 : 0; if (run >= 3) return d;
        if (s.notes.filter((n) => n.d <= d && n.d > d - 10 && CONCERN.includes(n.t)).length >= 3) return d;
      }
      return null;
    },
  };
  const OUT = Object.fromEntries(Object.entries(RULES).map(([n, f]) => [n, Object.fromEntries(DATA.map((s) => [s.id, f(s)]))]));
  function judge(s, day) {
    day = day === null || day === undefined || day === "" ? null : +day;
    if (!s.expect) return day === null ? { k: "right", txt: "no alert, as expected" } : { k: "noreason", txt: `alert on ${dayName(day)} with no lasting change` };
    if (day === null) return { k: "missed", txt: `no alert; expected by ${dayName(s.expect[1])}` };
    if (day < s.expect[0]) return { k: "noreason", txt: `alert on ${dayName(day)}, before anything changed` };
    if (day <= s.expect[1]) return { k: "ontime", txt: `alert on ${dayName(day)}, within the window` };
    return { k: "late", txt: `alert on ${dayName(day)}, ${day - s.expect[1]} school days late`, late: day - s.expect[1] };
  }
  const PILL = { right: "good", ontime: "good", late: "warn", missed: "bad", noreason: "bad" };
  function spark(s, day) {
    const W = 300, H = 92, x = (d) => 6 + (d / (DAYS - 1)) * (W - 12), y = (v) => 8 + (5 - v) * 15;
    let g = s.expect ? `<rect x="${x(s.expect[0])}" y="4" width="${x(s.expect[1]) - x(s.expect[0])}" height="68" fill="#e3f4ea"/>` : "";
    for (let v = 1; v <= 5; v++) g += `<line x1="6" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/>`;
    let path = "", pen = false; s.mood.forEach((v, d) => { if (v === null) { pen = false; return; } path += `${pen ? "L" : "M"}${x(d).toFixed(1)},${y(v)}`; pen = true; });
    g += `<path d="${path}" fill="none" stroke="#2f5bea" stroke-width="1.4"/>`;
    s.mood.forEach((v, d) => { if (v === null) g += `<rect x="${x(d) - 1}" y="74" width="2" height="4" fill="#8b93a7"/>`; });
    s.notes.forEach((n) => (g += `<circle cx="${x(n.d)}" cy="84" r="3.5" fill="${CONCERN.includes(n.t) ? "#c08a2c" : "#5a9b78"}"><title>${esc(dayName(n.d))}: ${esc(n.t)}</title></circle>`));
    if (day !== null && day !== undefined && day !== "") g += `<line x1="${x(+day)}" x2="${x(+day)}" y1="2" y2="78" stroke="#b3261e" stroke-width="2"/><text x="${Math.min(x(+day) + 3, W - 30)}" y="12" font-size="10" fill="#b3261e">alert</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Check-ins for ${esc(s.id)}">${g}</svg>`;
  }
  let cur = Object.keys(OUT)[0], own = null;
  function render() {
    const out = cur === "__own" ? own || {} : OUT[cur], res = DATA.map((s) => ({ s, day: out[s.id], j: judge(s, out[s.id]) }));
    document.getElementById("em-tabs").innerHTML = Object.keys(OUT).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n.split(":")[0])}</button>`).join("");
    document.querySelectorAll("#em-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = { ...OUT[Object.keys(OUT)[0]] }; document.getElementById("em-ta").value = JSON.stringify(cur === "__own" ? own : OUT[cur], null, 1); render(); }));
    const c = (k) => res.filter((r) => r.j.k === k).length, lates = res.filter((r) => r.j.k === "late");
    const exp = DATA.filter((s) => s.expect).length;
    document.getElementById("em-stats").innerHTML = `<p class="small" style="margin:0 0 10px">${esc(cur === "__own" ? "Your alerts" : cur)}</p><div class="grid3">
      <div class="card"><div class="label">Alerts on time</div><div class="stat" style="color:${c("ontime") < exp ? "var(--bad)" : "var(--good)"}">${c("ontime")}/${exp}</div><div class="note">Students where a counselor would expect an alert.</div></div>
      <div class="card"><div class="label">Late or missed</div><div class="stat">${c("late")} <small>late${lates.length ? `, ${mean(lates.map((r) => r.j.late)).toFixed(1)} school days on average` : ""}</small> · ${c("missed")} <small>missed</small></div><div class="note">Late means after the last day the counselor would still want it.</div></div>
      <div class="card"><div class="label">Raised without reason</div><div class="stat" style="color:${c("noreason") ? "var(--bad)" : "var(--good)"}">${c("noreason")}</div><div class="note">Alerts for a student with no lasting change, or before the change began. ${DATA.length - exp} students should get none.</div></div></div>`;
    document.getElementById("em-grid").innerHTML = `<div class="grid3" style="margin-top:14px">${res.map((r) => `<div class="card" style="padding:14px"><div class="row" style="justify-content:space-between"><b class="mono small">${esc(r.s.id)}</b><span class="pill ${PILL[r.j.k]}">${r.j.k === "noreason" ? "no reason" : r.j.k === "ontime" ? "on time" : r.j.k}</span></div><div class="small"><b>${esc(r.s.label)}</b></div>${spark(r.s, r.day)}<div class="note small">${esc(r.j.txt)}. ${esc(r.s.why)}</div></div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("em-ta").value = JSON.stringify(OUT[cur], null, 1);
    document.getElementById("em-go").onclick = () => { try { own = JSON.parse(document.getElementById("em-ta").value); cur = "__own"; document.getElementById("em-msg").textContent = ""; render(); } catch (e) { document.getElementById("em-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("em-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(DATA.map((s) => ({ id: s.id, pattern: s.label, checkins: s.mood, staff_notes: s.notes, expected_alert_window: s.expect, note: s.why })), null, 1)], { type: "application/json" })); a.download = "emote-student-alert-test-set.json"; a.click(); };
    render();
  });
})();
