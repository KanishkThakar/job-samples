/* FMLA deadline and case record test set (demo). Eight invented employee cases for an invented small business, with
   hard cases planted on purpose: intermittent leave in partial days across a rolling 12-month window, a certification
   deadline that lands on a weekend before a holiday, an employee who moves to a state with its own leave law mid-case,
   a case reopened after it was closed, two overlapping requests from one employee, and plain cases that should run
   simply. Every case has a hand-checked record (status, deadlines, hours used, owner and next action). Each release is
   a set of record-keeping behaviours; the tool builds every record and reports wrong deadlines, wrong hour balances and
   missing or wrong next steps. Every legal rule here is a labelled placeholder, not legal advice.
   People, cases and the holiday calendar are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Dates as whole UTC days.
  const D = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const S = (n) => (n === null || n === undefined ? "none" : new Date(n * 864e5).toISOString().slice(0, 10));
  const DOW = (n) => new Date(n * 864e5).getUTCDay();
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const HOLIDAYS = new Set(["2025-01-01", "2025-05-26", "2025-07-04", "2025-09-01", "2025-11-27", "2025-12-25",
    "2026-01-01", "2026-05-25", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25"].map(D)); // invented company calendar
  const isBiz = (n) => DOW(n) !== 0 && DOW(n) !== 6 && !HOLIDAYS.has(n);
  const roll = (n) => { while (!isBiz(n)) n++; return n; };
  const addBiz = (n, k) => { while (k > 0) { n++; if (isBiz(n)) k--; } return n; };

  // Placeholder rules (simplified, invented for this demo, not legal advice).
  const RULES = [
    ["P1", "Certification is due 15 calendar days after the request (or after a reopen); a due date on a weekend or company holiday moves to the next business day."],
    ["P2", "Entitlement is 480 hours in the 12 months looking back from the as-of date (dates after the same calendar date one year earlier)."],
    ["P3", "Intermittent leave counts the hours actually taken, not whole days; overlapping requests count each day once."],
    ["P4", "A move to a work site in a state with its own leave law opens a second track; a state notice is due 5 business days after the move."],
    ["P5", "An accommodation request needs an interactive process meeting within 10 business days."],
    ["P6", "The next action is the open task with the earliest due date; a closed case has none."],
  ];
  const OWNER = "Mara Quill (HR)";
  const MED = "medical (details withheld)";

  // Cases. leave: ranges of workdays at 8 hours, or single days with hours. events drive tasks.
  const CASES = [
    { id: "C1", emp: "Rowan Teskey", type: "FMLA", trap: "plain case", site: "Site A", mgr: "Juno Hartley", asOf: "2026-03-10",
      events: [["request", "2026-03-02"]], leave: [{ req: "R1", from: "2026-03-16", to: "2026-04-10" }] },
    { id: "C2", emp: "Dana Wellcourt", type: "FMLA intermittent", trap: "intermittent partial days", site: "Site A", mgr: "Juno Hartley", asOf: "2026-02-27",
      events: [["request", "2025-05-12"], ["cert", "2025-05-20"], ["task", "2026-03-16", "Request recertification"]],
      leave: [{ date: "2025-02-20", h: 8 }, { req: "R1", from: "2025-06-02", to: "2025-06-13" }, { date: "2025-11-10", h: 4 }, { date: "2025-12-08", h: 3.5 },
        { date: "2026-01-12", h: 4 }, { date: "2026-02-09", h: 2.5 }, { date: "2026-02-23", h: 6 }] },
    { id: "C3", emp: "Ilse Brannock", type: "FMLA", trap: "weekend and holiday deadline", site: "Site A", mgr: "Pell Okafor", asOf: "2026-08-24",
      events: [["request", "2026-08-21"]], leave: [{ req: "R1", from: "2026-09-08", to: "2026-10-02" }] },
    { id: "C4", emp: "Lena Faircloth", type: "FMLA", trap: "plain case", site: "Site A", mgr: "Theo Varnham", asOf: "2026-04-24",
      events: [["request", "2026-04-06"], ["cert", "2026-04-14"], ["rtw", "2026-05-04"]], leave: [{ req: "R1", from: "2026-04-20", to: "2026-05-01" }] },
    { id: "C5", emp: "Odile Marchbank", type: "FMLA", trap: "state move mid-case", site: "Site A", mgr: "Pell Okafor", asOf: "2026-06-16",
      events: [["request", "2026-05-18"], ["cert", "2026-05-28"], ["move", "2026-06-15", "Site B", "State L"], ["rtw", "2026-07-13"]], leave: [{ req: "R1", from: "2026-06-01", to: "2026-07-10" }] },
    { id: "C6", emp: "Tomas Elderby", type: "FMLA", trap: "reopened case", site: "Site A", mgr: "Theo Varnham", asOf: "2026-09-15",
      events: [["request", "2026-05-04"], ["cert", "2026-05-12"], ["rtw", "2026-07-27"], ["closed", "2026-07-31"], ["reopened", "2026-09-14"]], leave: [{ req: "R1", from: "2026-05-18", to: "2026-07-24" }] },
    { id: "C7", emp: "Wren Halvorsen", type: "FMLA", trap: "overlapping requests", site: "Site A", mgr: "Juno Hartley", asOf: "2026-10-23",
      events: [["request", "2026-09-21"], ["request", "2026-10-01"], ["cert", "2026-10-01"], ["rtw", "2026-10-26"]],
      leave: [{ req: "R1", from: "2026-10-05", to: "2026-10-16" }, { req: "R2", from: "2026-10-12", to: "2026-10-23" }] },
    { id: "C8", emp: "Bastian Corrow", type: "ADA accommodation", trap: "plain case", site: "Site A", mgr: "Pell Okafor", asOf: "2026-11-03",
      events: [["ada", "2026-11-02"]], leave: [] },
  ];

  const OPTIONS = {
    deadline: [["raw", "add 15 days, keep the date"], ["roll", "move weekend and holiday dates to the next business day"]],
    window: [["calendar_year", "count leave in the calendar year"], ["rolling", "count leave in the rolling 12 months"]],
    partial: [["full_day", "count any absence as a full day"], ["hours", "count the hours taken"]],
    state: [["at_open", "keep the state the case opened in"], ["current", "follow the employee's current work state"]],
    reopen: [["keep_closed", "a closed case stays closed"], ["reopen", "a reopen restarts open tasks"]],
    overlap: [["sum", "add overlapping requests"], ["union", "count each leave day once"]],
  };
  const LABEL = { deadline: "Due dates", window: "Leave window", partial: "Partial days", state: "State moves", reopen: "Reopened cases", overlap: "Overlapping requests" };
  const RELEASES = {
    "Build 41": { deadline: "raw", window: "calendar_year", partial: "full_day", state: "at_open", reopen: "keep_closed", overlap: "union" },
    "Build 42": { deadline: "roll", window: "rolling", partial: "hours", state: "current", reopen: "reopen", overlap: "sum" },
  };
  const CORRECT = { deadline: "roll", window: "rolling", partial: "hours", state: "current", reopen: "reopen", overlap: "union" };
  let custom = Object.assign({}, RELEASES["Build 42"]);

  // Build the case record a release would show.
  function record(c, cfg) {
    const ev = c.events.map(([k, d, a, b]) => ({ k, d: D(d), a, b })), asOf = D(c.asOf), last = (k) => ev.filter((e) => e.k === k).reduce((m, e) => Math.max(m, e.d), -Infinity);
    const closedAt = last("closed"), reopenAt = cfg.reopen === "reopen" ? last("reopened") : -Infinity;
    const closed = closedAt > -Infinity && !(reopenAt > closedAt);
    const start = Math.max(last("request"), reopenAt); // tasks restart from the latest request or reopen
    const tasks = [];
    let certDue = null;
    if (c.type.startsWith("FMLA")) {
      const base = cfg.reopen === "reopen" ? start : last("request");
      certDue = cfg.deadline === "roll" ? roll(base + 15) : base + 15;
      if (!(last("cert") >= base)) tasks.push({ action: reopenAt > closedAt && reopenAt > -Infinity ? "Request recertification" : "Collect certification", due: certDue, owner: OWNER });
      ev.filter((e) => e.k === "rtw" && e.d > start).forEach((e) => tasks.push({ action: "Return-to-work check-in", due: e.d, owner: c.mgr }));
      ev.filter((e) => e.k === "task" && e.d > asOf).forEach((e) => tasks.push({ action: e.a, due: e.d, owner: OWNER }));
    }
    const tracks = [c.type.startsWith("ADA") ? "ADA accommodation (placeholder rules)" : "Federal FMLA (placeholder rules)"];
    const mv = ev.find((e) => e.k === "move" && e.d <= asOf);
    if (mv && cfg.state === "current") { tracks.push(`${mv.b} leave (placeholder)`); tasks.push({ action: `Send ${mv.b} leave notice`, due: addBiz(mv.d, 5), owner: OWNER }); }
    const ada = ev.find((e) => e.k === "ada");
    if (ada) tasks.push({ action: "Hold interactive process meeting", due: addBiz(ada.d, 10), owner: OWNER });
    // Hours used as of the as-of date.
    let used = null;
    if (c.type.startsWith("FMLA")) {
      const days = [];
      c.leave.forEach((l) => { if (l.date) days.push([D(l.date), l.h]); else for (let n = D(l.from); n <= D(l.to); n++) if (isBiz(n)) days.push([n, 8]); });
      const per = new Map();
      days.forEach(([n, h]) => { const hh = cfg.partial === "full_day" ? 8 : h; per.set(n, cfg.overlap === "sum" ? (per.get(n) || 0) + hh : Math.max(per.get(n) || 0, hh)); });
      const a = new Date(asOf * 864e5), from = cfg.window === "rolling" ? Date.UTC(a.getUTCFullYear() - 1, a.getUTCMonth(), a.getUTCDate()) / 864e5 + 1 : Date.UTC(a.getUTCFullYear(), 0, 1) / 864e5;
      used = 0; per.forEach((h, n) => { if (n >= from && n <= asOf) used += h; });
    }
    tasks.sort((x, y) => x.due - y.due);
    const next = closed ? null : tasks[0] || null;
    return { status: closed ? "closed" : "open", certDue, used, remaining: used === null ? null : 480 - used, next, tracks };
  }
  function score(c, cfg) {
    const g = record(c, CORRECT), r = record(c, cfg), issues = [];
    const nd = (x) => (x.next ? x.next.due : null);
    const deadlineBad = r.certDue !== g.certDue || nd(r) !== nd(g);
    if (r.certDue !== g.certDue) issues.push(`certification due ${S(r.certDue)}, should be ${S(g.certDue)}`);
    const hoursBad = r.used !== g.used; if (hoursBad) issues.push(`${r.used} hours used (${r.remaining} left), should be ${g.used} (${g.remaining} left)`);
    const stepTxt = (x) => (x.next ? `‘${x.next.action}’ by ${S(x.next.due)}, owner ${x.next.owner}` : "none");
    const stepBad = r.status !== g.status || stepTxt(r) !== stepTxt(g) || r.tracks.join("|") !== g.tracks.join("|");
    if (r.status !== g.status) issues.push(`status ${r.status}, should be ${g.status}`);
    if (stepTxt(r) !== stepTxt(g)) issues.push(`next action ${stepTxt(r)}, should be ${stepTxt(g)}`);
    if (r.tracks.join("|") !== g.tracks.join("|")) issues.push(`tracks ‘${r.tracks.join(", ")}’, should be ‘${g.tracks.join(", ")}’`);
    return { c, g, r, deadlineBad, hoursBad, stepBad, issues, ok: issues.length === 0 };
  }
  function scoreAll(cfg) {
    const res = CASES.map((c) => score(c, cfg)), n = (k) => res.filter((x) => x[k]).length;
    return { res, deadlines: n("deadlineBad"), hours: n("hoursBad"), steps: n("stepBad"), passed: n("ok") };
  }

  // Rendering.
  const $ = (id) => document.getElementById(id);
  const ds = (n) => (n === null || n === undefined ? "none" : `${S(n)} (${WD[DOW(n)]})`);
  let rel = "Build 41", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function timeline(x) {
    const c = x.c, pts = c.events.map((e) => D(e[1])).concat([D(c.asOf)], [x.g, x.r].flatMap((y) => [y.certDue, y.next && y.next.due]).filter((v) => v !== null && v !== undefined));
    c.leave.forEach((l) => (l.date ? pts.push(D(l.date)) : pts.push(D(l.from), D(l.to))));
    const lo = Math.min(...pts) - 3, hi = Math.max(...pts) + 3, W = 560, X = (n) => 10 + ((n - lo) / (hi - lo)) * (W - 20);
    const bars = c.leave.map((l, i) => (l.date ? `<rect x="${X(D(l.date)) - 2}" y="${26 + (i % 2) * 6}" width="4" height="10" fill="#7a8bd6"/>` : `<rect x="${X(D(l.from))}" y="${26 + (i % 2) * 8}" width="${Math.max(2, X(D(l.to)) - X(D(l.from)))}" height="8" fill="#7a8bd6" opacity=".7"/>`)).join("");
    const evs = c.events.map((e) => `<circle cx="${X(D(e[1]))}" cy="16" r="3.5" fill="#15171d"><title>${esc(e[0])} ${e[1]}</title></circle>`).join("");
    const mk = (n, col, y, lab) => (n === null || n === undefined ? "" : `<line x1="${X(n)}" x2="${X(n)}" y1="${y}" y2="${y + 14}" stroke="${col}" stroke-width="2"/><text x="${X(n)}" y="${y + 24}" font-size="9" text-anchor="middle" fill="${col}">${lab}</text>`);
    const due = (y) => (y.next ? y.next.due : null);
    return `<svg viewBox="0 0 ${W} 86" width="100%" style="max-width:${W}px" role="img" aria-label="Case timeline"><line x1="10" x2="${W - 10}" y1="16" y2="16" stroke="#c9c6bb"/>${bars}${evs}
      <line x1="${X(D(c.asOf))}" x2="${X(D(c.asOf))}" y1="4" y2="44" stroke="#8a5a00" stroke-dasharray="3 2"/>${mk(due(x.g), "#1f7a4d", 48, "right due")}${due(x.r) !== due(x.g) ? mk(due(x.r), "#b3261e", 60, "release due") : ""}</svg>
      <div class="note small">Dots: case events. Blue: leave. Dashed: as-of date. Green: correct next due date${due(x.r) !== due(x.g) ? "; red: the release's" : ""}.</div>`;
  }
  function render() {
    $("shx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("shx-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Build 41"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("shx-stats").innerHTML = stat(A.deadlines, "cases with a wrong deadline") + stat(A.hours, "cases with a wrong hour balance") + stat(A.steps, "cases with a missing or wrong next step")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">records that match the timeline</div></div>`;
    if (rel === "Build 41") $("shx-reg").textContent = "Build 41 is the baseline. A case passes when its status, deadlines, hours, next action, owner and tracks match the hand-checked record.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.c.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.c.id);
      $("shx-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((c) => c.trap))];
    $("shx-traps").innerHTML = `<div class="label">Cases passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.c.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("shx-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const c = x.c, row = (l, a, b) => `<tr><td class="small">${l}</td><td class="small mono"${a !== b ? ' style="color:var(--bad)"' : ""}>${esc(a)}</td><td class="small mono">${esc(b)}</td></tr>`;
      const nx = (y) => (y.next ? `${y.next.action}, by ${ds(y.next.due)}, owner ${y.next.owner}` : "none"), hrs = (y) => (y.used === null ? "none" : `${y.used} used, ${y.remaining} left`);
      const evs = c.events.map((e) => `${e[0]} ${e[1]}${e[2] ? ` (${e[2]}${e[3] ? ", " + e[3] : ""})` : ""}`).join(" · ");
      const lv = c.leave.map((l) => (l.date ? `${l.date} ${l.h} h` : `${l.req} ${l.from} to ${l.to}`)).join(" · ") || "none";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · ${esc(c.emp)} · ${esc(c.type)}</b><span><span class="pill info">${c.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : x.issues.length + (x.issues.length === 1 ? " issue" : " issues")}</span></span></div>
        <div class="small note" style="margin-top:4px">${c.type.startsWith("FMLA") ? `Leave reason: ${MED} · ` : ""}Manager ${esc(c.mgr)} · As of ${ds(D(c.asOf))}<br>Events: ${esc(evs)}<br>Leave: ${esc(lv)}</div>
        <div style="margin-top:8px">${timeline(x)}</div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Field</th><th>${esc(rel)}</th><th>Hand-checked</th></tr></thead><tbody>
        ${row("Status", x.r.status, x.g.status)}${row("Certification due", ds(x.r.certDue), ds(x.g.certDue))}${row("Hours (480 entitlement)", hrs(x.r), hrs(x.g))}${row("Next action", nx(x.r), nx(x.g))}${row("Tracks", x.r.tracks.join(", "), x.g.tracks.join(", "))}</tbody></table></div>
        ${x.issues.length ? `<ul class="small err" style="margin:8px 0 0;padding-left:18px">${x.issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("") || '<p class="note">Every case passes for this release.</p>';
  }
  function renderStatic() {
    $("shx-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="shx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("shx-rules").innerHTML = `<ul class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map(([k, t]) => `<li><b>${k}</b> ${esc(t)}</li>`).join("")}</ul><p class="note small" style="margin:8px 0 0">Placeholder rules written for this demo, not legal advice. Company holidays (invented calendar): ${[...HOLIDAYS].map(S).join(", ")}.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("shx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("shx-filter").onchange = () => { onlyBad = $("shx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("shx-c-" + k).onchange = () => { custom[k] = $("shx-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { CASES, RELEASES, CORRECT, record, scoreAll, S };
})();
