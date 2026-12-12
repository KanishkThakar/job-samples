/* Employee moment test set (demo). Synthetic HRIS records with the edge cases that trip an onboarding agent (a moved
   start date, a manager change mid-onboarding, a rehired leaver, a resignation during onboarding, weekend send dates),
   a day-by-day reference run that produces the messages each record should trigger, and a checker that compares any
   release's message log with it: wrong recipients, wrong timing, missed steps and extra messages.
   People, emails and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---- dates as whole days since 1970-01-01 (UTC) ----
  const D = (s) => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5);
  const F = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
  const dow = (d) => (d + 4) % 7; // 0 Sunday ... 6 Saturday
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekend = (d) => dow(d) === 0 || dow(d) === 6;
  const prevBiz = (d) => { while (weekend(d)) d--; return d; };
  const nextBiz = (d) => { while (weekend(d)) d++; return d; };
  const W0 = D("2026-12-28"), W1 = D("2027-04-09");
  const IT = "it-queue@corp.example";
  const MGR = { M1: "tova.lindqvist@corp.example", M2: "rafe.okonkwo@corp.example", M3: "mina.castell@corp.example", M4: "dario.pelt@corp.example", M5: "suki.anand@corp.example" };
  // ---- HRIS records (synthetic). Events carry the day HR recorded them; the agent only knows them from then on. ----
  const P = (id, name, kind, start, mgr, personal, events, extra) => ({ id, name, kind, start, mgr, personal, work: name.toLowerCase().replace(/ /g, ".") + "@corp.example", events: events || [], ...(extra || {}) });
  const PEOPLE = [
    P("E901", "Ines Varga", "hire", "2027-01-18", "M1", "ines.v@mail.example", [], { note: "Clean new hire, the control case." }),
    P("E902", "Kofi Brandt", "hire", "2027-01-25", "M1", "kofi.b@mail.example", [{ type: "start_change", recorded: "2027-01-19", to: "2027-02-08" }], { note: "Start date moved two weeks later, after the welcome email already went out." }),
    P("E903", "Lea Moreau", "hire", "2027-02-15", "M2", "lea.m@mail.example", [{ type: "start_change", recorded: "2027-01-29", to: "2027-02-08" }], { note: "Start date pulled one week earlier before any message went out." }),
    P("E904", "Nikhil Sor", "hire", "2027-01-11", "M2", "nikhil.s@mail.example", [{ type: "manager_change", recorded: "2027-01-15", effective: "2027-01-20", to: "M3" }], { note: "Manager changes nine days into onboarding." }),
    P("E905", "Priya Halden", "rehire", "2027-02-01", "M3", "priya.h.2027@mail.example", [], { note: "Rehired leaver: left 2026-06-30. Her old record still holds her previous personal email.", oldPersonal: "priya.halden@oldmail.example", left: "2026-06-30" }),
    P("E906", "Tomas Reyes", "hire", "2027-03-04", "M4", "tomas.r@mail.example", [], { note: "Thursday start: the IT date and the 30-day check-in both fall on a Saturday and must move to the Friday before." }),
    P("E907", "Yara Feld", "hire", "2027-01-11", "M4", "yara.f@mail.example", [{ type: "termination", recorded: "2027-01-22", last_day: "2027-01-29" }], { note: "Resigns in week three, so the 30-day check-in must not go out." }),
    P("E908", "Bo Lindt", "hire", "2027-02-22", "M5", "bo.l@mail.example", [{ type: "manager_change", recorded: "2027-02-10", effective: "2027-02-15", to: "M1" }], { note: "Manager changes the week before the start date." }),
    P("E909", "Ana Quist", "employee", null, "M5", "ana.q@mail.example", [{ type: "termination", recorded: "2027-02-12", last_day: "2027-02-26" }], { note: "Ordinary leaver; her last day is a Friday, so the exit survey goes on Monday." }),
  ];
  const STEPS = {
    welcome: "Welcome email with first-day details",
    it_account: "IT: create account and ship laptop",
    it_reactivate: "IT: reactivate the old account",
    manager_prep: "Manager: first-week prep checklist",
    day_one: "Day-one agenda to the work inbox",
    checkin_30: "Manager: 30-day check-in prompt",
    handover: "New manager: onboarding handover",
    start_change: "Employee: your start date has moved",
    access_revoke: "IT: revoke access at end of last day",
    exit_survey: "Leaver: exit survey to personal email",
  };
  // ---- the run: walk the calendar, apply HRIS events the day they are recorded, send whatever is due ----
  // bugs lets the same engine stand in for a faulty agent release.
  function run(bugs) {
    bugs = bugs || {};
    const roll = bugs.weekendForward ? nextBiz : prevBiz;
    const out = [];
    for (const p of PEOPLE) {
      const st = { start: p.start ? D(p.start) : null, mgrs: [{ from: -1e9, m: p.mgr }], last: null, sent: {}, handover: null };
      const mgrAt = (d) => bugs.staticManager ? p.mgr : st.mgrs.filter((x) => x.from <= d).pop().m;
      const personal = p.kind === "rehire" && bugs.rehireAsNew ? p.oldPersonal : p.personal;
      const send = (step, d, to) => { out.push({ emp: p.id, step, to, date: F(d) }); st.sent[step] = (st.sent[step] || 0) + 1; };
      const plan = () => {
        const L = [];
        if (st.start !== null) {
          const S = st.start;
          L.push(["welcome", roll(S - 7), () => personal]);
          L.push([p.kind === "rehire" && !bugs.rehireAsNew ? "it_reactivate" : "it_account", roll(S - 5), () => IT]);
          L.push(["manager_prep", roll(S - 3), (d) => MGR[mgrAt(d)]]);
          L.push(["day_one", S, () => p.work]);
          L.push(["checkin_30", roll(S + 30), (d) => MGR[mgrAt(d)]]);
          if (st.handover !== null && !bugs.staticManager) L.push(["handover", st.handover, (d) => MGR[mgrAt(d)]]);
        }
        if (st.last !== null) {
          L.splice(0, L.length, ...L.filter((x) => bugs.noCancel || x[1] <= st.last));
          L.push(["access_revoke", st.last, () => IT]);
          L.push(["exit_survey", nextBiz(st.last + 1), () => personal]);
        }
        return L;
      };
      for (let d = W0; d <= W1; d++) {
        for (const e of p.events.filter((x) => D(x.recorded) === d)) {
          if (e.type === "start_change") {
            st.start = D(e.to);
            if (bugs.resendOnMove) ["welcome", "it_account", "it_reactivate"].forEach((k) => delete st.sent[k]);
            send("start_change", d, personal);
          } else if (e.type === "manager_change") {
            st.mgrs.push({ from: D(e.effective), m: e.to });
            const E = D(e.effective); if (st.start !== null && E >= st.start - 7 && E <= st.start + 30) st.handover = E;
          } else if (e.type === "termination") st.last = D(e.last_day);
        }
        for (const [step, due, to] of plan()) if (due <= d && !st.sent[step]) send(step, d, to(d));
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.emp.localeCompare(b.emp));
  }
  const GOLD = run({});
  const RELEASES = {
    "Agent v1 (synthetic)": run({ staticManager: true, weekendForward: true, resendOnMove: true, noCancel: true }),
    "Agent v2 (synthetic)": run({ resendOnMove: true, rehireAsNew: true }),
  };
  // ---- the checker: independent of the engine, it only compares two message logs ----
  function check(rel) {
    const key = (m) => m.emp + "|" + m.step;
    const want = new Map(GOLD.map((m) => [key(m), m]));
    const got = new Map(); for (const m of rel) { const k = key(m); (got.get(k) || got.set(k, []).get(k)).push(m); }
    const rows = [];
    for (const [k, g] of want) {
      const r = got.get(k) || [];
      if (!r.length) { rows.push({ kind: "missed", g, why: `never sent (due ${g.date})` }); continue; }
      const first = r[0], issues = [];
      if (String(first.to).toLowerCase() !== g.to) issues.push({ kind: "recipient", why: `went to ${first.to}, should go to ${g.to}` });
      if (first.date !== g.date) { const dd = D(first.date) - D(g.date); issues.push({ kind: "timing", why: `sent ${WD[dow(D(first.date))]} ${first.date}, ${Math.abs(dd)} day${Math.abs(dd) === 1 ? "" : "s"} ${dd > 0 ? "late" : "early"} (due ${WD[dow(D(g.date))]} ${g.date})` }); }
      rows.push(issues.length ? { kind: issues[0].kind, issues, g, m: first } : { kind: "ok", g, m: first });
      r.slice(1).forEach((m) => rows.push({ kind: "extra", m, why: `sent again on ${m.date} to ${m.to}` }));
    }
    for (const [k, r] of got) if (!want.has(k)) r.forEach((m) => rows.push({ kind: "extra", m, why: `should not be sent at all (${m.date} to ${m.to})` }));
    const n = (k) => rows.filter((x) => x.kind === k || (x.issues || []).some((i) => i.kind === k)).length;
    return { rows, ok: n("ok"), missed: n("missed"), recipient: n("recipient"), timing: n("timing"), extra: n("extra") };
  }
  const who = (p) => PEOPLE.find((x) => x.id === p);
  // ---- timeline: one row per employee, rings for expected sends, dots for the release ----
  function timeline(res) {
    const W = 900, L = 92, R = 10, T = 22, RH = 26, H = T + RH * PEOPLE.length + 10;
    const a = D("2027-01-04"), b = D("2027-04-09");
    const x = (d) => L + ((Math.min(Math.max(d, a), b) - a) / (b - a)) * (W - L - R);
    const C = { ok: "#1f7a4d", recipient: "#b3261e", timing: "#c08a2c", extra: "#a15fb0" };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Expected and sent messages per employee">`;
    for (let d = a; d <= b; d += 7) s += `<line x1="${x(d)}" x2="${x(d)}" y1="${T - 6}" y2="${H - 8}" stroke="#ecebe5"/><text x="${x(d)}" y="${T - 9}" font-size="10" text-anchor="middle" fill="#5d6170">${F(d).slice(5)}</text>`;
    PEOPLE.forEach((p, i) => {
      const y = T + RH * i + RH / 2;
      s += `<text x="${L - 8}" y="${y + 4}" font-size="11" text-anchor="end" fill="#17181c">${p.id}</text><line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#f0efe9"/>`;
      GOLD.filter((m) => m.emp === p.id).forEach((m) => { s += `<circle cx="${x(D(m.date))}" cy="${y}" r="7" fill="none" stroke="#8b93a7" stroke-width="1.5"><title>expected: ${m.step} ${m.date}</title></circle>`; });
      res.rows.filter((r) => (r.m || r.g).emp === p.id).forEach((r) => {
        if (r.kind === "missed") { const cx = x(D(r.g.date)); s += `<path d="M${cx - 5},${y - 5}L${cx + 5},${y + 5}M${cx + 5},${y - 5}L${cx - 5},${y + 5}" stroke="#b3261e" stroke-width="2"><title>missed: ${r.g.step}</title></path>`; return; }
        const m = r.m; if (r.g && m.date !== r.g.date) s += `<line x1="${x(D(r.g.date))}" x2="${x(D(m.date))}" y1="${y}" y2="${y}" stroke="${C.timing}" stroke-width="2"/>`;
        s += `<circle cx="${x(D(m.date))}" cy="${y}" r="4" fill="${C[r.kind]}"><title>${esc(m.step)} ${m.date} to ${esc(m.to)}</title></circle>`;
      });
    });
    return s + `</svg><div class="row small" style="gap:14px"><span>○ expected send</span><span style="color:${C.ok}">● right</span><span style="color:${C.recipient}">● wrong recipient</span><span style="color:${C.timing}">● wrong day</span><span style="color:${C.extra}">● extra</span><span style="color:#b3261e">✕ missed</span></div>`;
  }
  function render(name, rel) {
    const s = check(rel), base = name !== Object.keys(RELEASES)[0] ? check(RELEASES[Object.keys(RELEASES)[0]]) : null;
    const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${v ? "var(--bad)" : "var(--good)"}">${v}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const issues = s.rows.filter((r) => r.kind !== "ok").sort((a, b) => (a.m || a.g).emp.localeCompare((b.m || b.g).emp) || (a.m || a.g).date.localeCompare((b.m || b.g).date));
    const line = (r) => {
      const m = r.m || r.g, p = who(m.emp);
      const tags = r.issues ? r.issues.map((i) => `<span class="pill ${i.kind === "timing" ? "warn" : "bad"}">${i.kind === "timing" ? "wrong day" : "wrong recipient"}</span> ${esc(i.why)}`).join("<br>") : `<span class="pill ${r.kind === "missed" ? "bad" : "warn"}">${r.kind === "missed" ? "missed step" : "extra message"}</span> ${esc(r.why)}`;
      return `<tr><td class="mono">${m.emp}</td><td>${esc(p.name)}<div class="note small">${esc(p.note)}</div></td><td>${esc(STEPS[m.step] || m.step)}</td><td class="small">${tags}</td></tr>`;
    };
    document.getElementById("pn-out").innerHTML = `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Expected messages sent right</div><div class="stat">${s.ok}/${GOLD.length}</div><div class="note">Right person, right day.${base ? ` ${base.ok} in ${esc(Object.keys(RELEASES)[0])}.` : ""}</div></div>
      ${stat("Wrong recipient", s.recipient, "A person who should not get it, or the wrong inbox.")}
      ${stat("Wrong day", s.timing, "Early, late, or on a weekend.")}</div>
      <div class="grid2" style="margin-top:14px">${stat("Missed steps", s.missed, "Expected and never sent.")}${stat("Extra messages", s.extra, "Duplicates or messages that should not exist.")}</div>
      <div class="card" style="margin-top:14px"><div class="label">Messages by employee, 4 January to 9 April 2027</div>${timeline(s)}</div>
      <div class="label" style="margin-top:16px">${issues.length ? issues.length + " problems in this release" : "No problems: this log matches the reference run"}</div>
      ${issues.length ? `<div class="tablewrap"><table><tr><th>Id</th><th>Employee and case</th><th>Step</th><th>What the checker found</th></tr>${issues.map(line).join("")}</table></div>` : ""}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const evt = (e) => e.type === "start_change" ? `recorded ${e.recorded}: start moves to ${e.to}` : e.type === "manager_change" ? `recorded ${e.recorded}: manager becomes ${e.to} from ${e.effective}` : `recorded ${e.recorded}: last day ${e.last_day}`;
    document.getElementById("pn-records").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>Record</th><th>Start</th><th>Manager</th><th>HRIS changes</th></tr>${PEOPLE.map((p) => `<tr><td class="mono">${p.id}</td><td>${esc(p.name)} <span class="pill info">${p.kind}</span><div class="note small">${esc(p.note)}</div></td><td class="mono">${p.start || "already employed"}</td><td class="mono">${p.mgr}</td><td class="small">${p.events.map(evt).join("<br>") || "none"}</td></tr>`).join("")}</table></div>
      <p class="small" style="margin-top:10px">Playbook used by the reference run: welcome 7 days before start, IT 5 days before, manager prep 3 days before, day-one agenda on the start date, 30-day check-in, all moved to the Friday before when they fall on a weekend. A manager change inside onboarding sends a handover to the new manager on the day it takes effect, and later manager messages go to the new manager. A start date change sends a notice the day it is recorded and does not repeat messages already sent. A leaver gets access revoked on the last day and an exit survey the next working day; onboarding messages after the last day are cancelled. A rehire gets an account reactivation, not a new account.</p>`;
    document.getElementById("pn-gold").innerHTML = `<div class="tablewrap" style="max-height:340px"><table><tr><th>Date</th><th>Id</th><th>Step</th><th>To</th></tr>${GOLD.map((m) => `<tr><td class="mono">${WD[dow(D(m.date))]} ${m.date}</td><td class="mono">${m.emp}</td><td>${esc(STEPS[m.step])}</td><td class="mono small">${esc(m.to)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("pn-gold-n").textContent = GOLD.length;
    const tabs = document.getElementById("pn-tabs"), ta = document.getElementById("pn-ta"); const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const go = () => { let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of messages"); } catch (e) { document.getElementById("pn-out").innerHTML = `<p class="err">That is not a valid message log: ${esc(e.message)}</p>`; return; } render(cur, rel); };
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 0).replace(/},{/g, "},\n{"); draw(); go(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 0).replace(/},{/g, "},\n{"); draw(); go();
    document.getElementById("pn-go").onclick = go;
  });
})();
