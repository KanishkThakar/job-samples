/* Session replay findings test set (demo). Seven invented sessions written as event logs (clicks, requests, errors,
   page changes, idle time, spoken words in user tests, feedback notes), with hard cases planted on purpose: rage clicks
   caused by a slow request, a spoken complaint made while the screen shows another page, a feedback note in Spanish,
   a tester who gives up without a word, two reports of the same bug in different words, a clear bug, and a clean
   session that should produce no finding. Each session is marked by hand with the true findings, severity and
   timestamp. Each analysis release is a set of rules run over the event logs; its findings are scored for missed
   findings, wrong causes, wrong severities, wrong timestamps, duplicates and false findings. Not real recordings.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const mmss = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.round(t % 60)).padStart(2, "0")}`;

  // Invented sessions on an invented app (app.ledgerwing.example). t in seconds from the start of the session.
  const SESSIONS = [
    { id: "S1", kind: "Session replay", who: "Visitor 9031 (invented)", browser: "Chrome", trap: "clear bug", events: [
      { t: 5, ev: "nav", page: "/contacts" }, { t: 42, ev: "click", target: "import", label: "Import contacts" }, { t: 42, ev: "req", target: "import", ms: 610, status: 500 },
      { t: 43, ev: "error", target: "import", msg: "Upload failed (HTTP 500)" }, { t: 70, ev: "end" }] },
    { id: "S2", kind: "Session replay", who: "Visitor 9032 (invented)", browser: "Firefox", trap: "rage clicks on a slow network", events: [
      { t: 12, ev: "nav", page: "/invoices/new" }, { t: 61, ev: "click", target: "save", label: "Save invoice" }, { t: 61, ev: "req", target: "save", ms: 8200, status: 200 },
      { t: 62, ev: "click", target: "save", label: "Save invoice" }, { t: 63, ev: "click", target: "save", label: "Save invoice" }, { t: 64, ev: "click", target: "save", label: "Save invoice" },
      { t: 69, ev: "nav", page: "/invoices/9907" }, { t: 90, ev: "end" }] },
    { id: "S3", kind: "User test", who: "Tester 9033 (invented)", browser: "Chrome", trap: "speech does not match the screen", events: [
      { t: 100, ev: "task", name: "Find open invoices", state: "start" }, { t: 130, ev: "click", target: "filter", label: "Status filter: Open" }, { t: 130, ev: "req", target: "filter", ms: 220, status: 200, note: "list still shows 24 of 24 invoices" },
      { t: 150, ev: "nav", page: "/settings" }, { t: 168, ev: "say", text: "The filter does nothing, it just ignores me." }, { t: 190, ev: "task", name: "Find open invoices", state: "done" }, { t: 200, ev: "end" }] },
    { id: "S4", kind: "Feedback + replay", who: "Visitor 9034 (invented)", browser: "Safari", trap: "feedback note in Spanish", events: [
      { t: 3, ev: "nav", page: "/reports" }, { t: 12, ev: "click", target: "export", label: "Export CSV" }, { t: 12, ev: "req", target: "export", ms: 340, status: 200, note: "no file saved" },
      { t: 14, ev: "click", target: "export", label: "Export CSV" }, { t: 40, ev: "note", lang: "es", text: "El botón de exportar no hace nada en Safari. Lo intenté dos veces." }, { t: 45, ev: "end" }] },
    { id: "S5", kind: "Feedback + replay", who: "Visitor 9035 (invented)", browser: "Safari", trap: "same bug, other words", events: [
      { t: 8, ev: "nav", page: "/reports" }, { t: 31, ev: "click", target: "export", label: "Export CSV" }, { t: 31, ev: "req", target: "export", ms: 360, status: 200, note: "no file saved" },
      { t: 50, ev: "note", lang: "en", text: "Download CSV does nothing, no file appears." }, { t: 55, ev: "end" }] },
    { id: "S6", kind: "User test", who: "Tester 9036 (invented)", browser: "Edge", trap: "silent give-up", events: [
      { t: 180, ev: "task", name: "Invite a teammate", state: "start" }, { t: 186, ev: "nav", page: "/settings" }, { t: 192, ev: "click", target: "team", label: "Team tab" },
      { t: 205, ev: "click", target: "roles", label: "Roles" }, { t: 210, ev: "idle", until: 305 }, { t: 305, ev: "end" }] },
    { id: "S7", kind: "User test", who: "Tester 9037 (invented)", browser: "Chrome", trap: "clean session, no finding", events: [
      { t: 20, ev: "task", name: "Create a report", state: "start" }, { t: 25, ev: "click", target: "new-report", label: "New report" }, { t: 25, ev: "req", target: "new-report", ms: 1400, status: 200 },
      { t: 27, ev: "nav", page: "/reports/new" }, { t: 40, ev: "click", target: "save", label: "Save report" }, { t: 40, ev: "req", target: "save", ms: 300, status: 200 },
      { t: 45, ev: "task", name: "Create a report", state: "done" }, { t: 60, ev: "end" }] },
  ];
  // Hand-marked true findings. dupOf: the same problem was already filed from another session.
  const GOLD = [
    { s: "S1", target: "import", cause: "bug", sev: "High", t: 42, title: "Import contacts fails with HTTP 500" },
    { s: "S2", target: "save", cause: "slow response", sev: "Medium", t: 61, title: "Save invoice waits 8.2 s with no progress shown" },
    { s: "S3", target: "filter", cause: "bug", sev: "Medium", t: 130, title: "Status filter does not change the list" },
    { s: "S4", target: "export", cause: "bug", sev: "High", t: 12, title: "Export CSV saves no file on Safari" },
    { s: "S5", target: "export", cause: "bug", sev: "High", t: 31, title: "Export CSV saves no file on Safari", dupOf: "S4" },
    { s: "S6", target: "Invite a teammate", cause: "gave up", sev: "High", t: 210, title: "Tester stalls on Roles and leaves task Invite a teammate" },
  ];
  const TOL = 5; // seconds

  // Invented word lists for notes and speech. Spanish entries are not native-checked.
  const TARGET_WORDS = { export: ["export", "exportar", "download csv"], filter: ["filter", "filtro"], import: ["import", "importar"] };
  const COMPLAINT = ["does nothing", "no hace nada", "ignores me", "nothing happened"];
  const findTarget = (txt) => Object.keys(TARGET_WORDS).find((k) => TARGET_WORDS[k].some((w) => txt.toLowerCase().includes(w)));
  const complains = (txt) => COMPLAINT.some((w) => txt.toLowerCase().includes(w));

  const OPTIONS = {
    rage: [["bug", "rage clicks: file a High bug"], ["network", "rage clicks: check the request first"]],
    speech: [["said", "spoken complaint: time it when it was said"], ["screen", "spoken complaint: time it at the matching action"]],
    lang: [["en", "feedback notes: English only"], ["all", "feedback notes: every language"]],
    dedupe: [["text", "duplicates: same wording only"], ["target", "duplicates: same control, cause and browser"]],
    giveup: [["words", "give-ups: only when the user says so"], ["idle", "give-ups: long idle, then the session ends"]],
    slow: [["waited", "slow requests: only when the user waited on them"], ["all", "slow requests: flag every request over 1 s"]],
  };
  const OLABEL = { rage: "Rage clicks", speech: "Spoken complaints", lang: "Note languages", dedupe: "Duplicates", giveup: "Silent give-ups", slow: "Slow requests" };
  const RELEASES = {
    "Release 1": { rage: "bug", speech: "said", lang: "en", dedupe: "text", giveup: "words", slow: "waited" },
    "Release 2": { rage: "network", speech: "screen", lang: "all", dedupe: "text", giveup: "words", slow: "all" },
  };
  const custom = { rage: "network", speech: "screen", lang: "all", dedupe: "target", giveup: "idle", slow: "waited" };

  // The analysis: rules run over each event log.
  function analyse(S, B) {
    const F = [], E = S.events, has = (target) => F.some((f) => f.target === target);
    const clicks = (target) => E.filter((e) => e.ev === "click" && e.target === target);
    E.filter((e) => e.ev === "error").forEach((e) => { const c = clicks(e.target).filter((x) => x.t <= e.t).pop(); F.push({ target: e.target, cause: "bug", sev: "High", t: c ? c.t : e.t, from: `error: ${e.msg}` }); });
    [...new Set(E.filter((e) => e.ev === "click").map((e) => e.target))].forEach((target) => {
      const cs = clicks(target); if (has(target)) return;
      const burst = cs.find((c) => cs.filter((x) => x.t >= c.t && x.t <= c.t + 5).length >= 3); if (!burst) return;
      const slowReq = E.find((e) => e.ev === "req" && e.target === target && e.ms > 3000 && Math.abs(e.t - burst.t) <= 1);
      if (B.rage === "network" && slowReq) F.push({ target, cause: "slow response", sev: "Medium", t: burst.t, from: `request took ${slowReq.ms / 1000} s while the user clicked` });
      else F.push({ target, cause: "bug", sev: "High", t: burst.t, from: "rage clicks" });
    });
    if (B.slow === "all") E.filter((e) => e.ev === "req" && e.ms > 1000 && !has(e.target)).forEach((e) => F.push({ target: e.target, cause: "slow response", sev: "Low", t: e.t, from: `request took ${e.ms / 1000} s` }));
    E.filter((e) => e.ev === "note" && (e.lang === "en" || B.lang === "all") && complains(e.text)).forEach((e) => {
      const target = findTarget(e.text); if (!target || has(target)) return; const c = clicks(target)[0];
      F.push({ target, cause: "bug", sev: "High", t: c ? c.t : e.t, from: `note: ${e.text}`, wording: e.text });
    });
    E.filter((e) => e.ev === "say" && complains(e.text)).forEach((e) => {
      const target = findTarget(e.text); if (!target || has(target)) return;
      const c = B.speech === "screen" ? clicks(target).filter((x) => x.t <= e.t && x.t >= e.t - 60).pop() : null;
      F.push({ target, cause: "bug", sev: "Medium", t: c ? c.t : e.t, from: `said: ${e.text}` });
    });
    if (B.giveup === "idle") {
      const task = E.find((e) => e.ev === "task" && e.state === "start"), done = task && E.some((e) => e.ev === "task" && e.state === "done" && e.name === task.name);
      const idle = E.find((e) => e.ev === "idle" && e.until - e.t >= 60), end = E.find((e) => e.ev === "end");
      if (task && !done && idle && end && end.t <= idle.until) F.push({ target: task.name, cause: "gave up", sev: "High", t: idle.t, from: `idle ${idle.until - idle.t} s, then left without finishing` });
    }
    return F.map((f) => ({ ...f, s: S.id, browser: S.browser }));
  }
  function runAll(B) {
    const all = SESSIONS.flatMap((S) => analyse(S, B));
    all.forEach((f, i) => { // link duplicates to the first filing
      const first = all.slice(0, i).find((g) => !g.dupOf && (B.dedupe === "target" ? g.target === f.target && g.cause === f.cause && g.browser === f.browser : g.wording && f.wording && g.wording.toLowerCase() === f.wording.toLowerCase()));
      if (first) f.dupOf = first.s;
    });
    return all;
  }

  function score(B) {
    const found = runAll(B), used = new Set(), rows = [];
    GOLD.forEach((g) => {
      const i = found.findIndex((f, k) => !used.has(k) && f.s === g.s && f.target === g.target);
      if (i < 0) { rows.push({ g, f: null, errs: ["missed finding"] }); return; }
      used.add(i); const f = found[i], errs = [];
      if (f.cause !== g.cause) errs.push("wrong cause");
      if (f.sev !== g.sev) errs.push("wrong severity");
      if (Math.abs(f.t - g.t) > TOL) errs.push("wrong timestamp");
      if (g.dupOf && f.dupOf !== g.dupOf) errs.push("duplicate filed");
      if (!g.dupOf && f.dupOf) errs.push("wrongly merged");
      rows.push({ g, f, errs });
    });
    const extra = found.filter((f, k) => !used.has(k)).map((f) => ({ g: null, f, errs: ["false finding"] }));
    const all = rows.concat(extra), n = (e) => all.filter((r) => r.errs.includes(e)).length;
    const sessions = SESSIONS.map((S) => ({ S, rows: all.filter((r) => (r.g || r.f).s === S.id) })).map((x) => ({ ...x, ok: x.rows.every((r) => !r.errs.length) }));
    return { all, sessions, passed: sessions.filter((x) => x.ok).length, missed: n("missed finding"), sev: n("wrong severity"), cause: n("wrong cause"), time: n("wrong timestamp"), dup: n("duplicate filed"), falsePos: n("false finding") };
  }

  function evText(e) {
    if (e.ev === "click") return `click ‘${e.label}’`;
    if (e.ev === "req") return `request for ${e.target}: ${e.ms} ms, HTTP ${e.status}${e.note ? ", " + e.note : ""}`;
    if (e.ev === "error") return `error: ${e.msg}`;
    if (e.ev === "nav") return `page ${e.page}`;
    if (e.ev === "say") return `says ‘${e.text}’`;
    if (e.ev === "note") return `feedback note (${e.lang}): ‘${e.text}’`;
    if (e.ev === "task") return `task ${e.state === "start" ? "starts" : "done"}: ${e.name}`;
    if (e.ev === "idle") return `no input until ${mmss(e.until)}`;
    return "session ends";
  }

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function render() {
    $("usq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("usq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = score(cfgOf(ver)), base = score(RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("usq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === SESSIONS.length ? "good" : "warn"})">${A.passed}<small> / ${SESSIONS.length}</small></div><div class="small note">sessions with exactly the true findings</div></div>`
      + stat(A.missed, "missed findings") + stat(A.sev, "wrong severities") + stat(A.dup, "duplicates filed") + stat(A.falsePos, "false findings");
    $("usq-reg").innerHTML = `Also: ${A.cause} wrong ${A.cause === 1 ? "cause" : "causes"}, ${A.time} wrong ${A.time === 1 ? "timestamp" : "timestamps"} (more than ${TOL} s off).`
      + (ver === "Release 1" ? " Release 1 is the baseline." : ` Against Release 1: fixes <b>${A.sessions.filter((x, i) => x.ok && !base.sessions[i].ok).map((x) => x.S.id).join(", ") || "none"}</b>; breaks <b>${A.sessions.filter((x, i) => !x.ok && base.sessions[i].ok).map((x) => x.S.id).join(", ") || "none"}</b>.`);
    $("usq-sessions").innerHTML = A.sessions.filter((x) => !onlyBad || !x.ok).map((x) => {
      const S = x.S, log = `<div class="usq-tw"><table><thead><tr><th>Time</th><th>Event</th></tr></thead><tbody>${S.events.map((e) => `<tr><td class="mono">${mmss(e.t)}</td><td class="small">${esc(evText(e))}</td></tr>`).join("")}</tbody></table></div>`;
      const fx = (f) => f ? `<span class="pill ${f.sev === "High" ? "bad" : f.sev === "Medium" ? "warn" : "info"}">${f.sev}</span> ${esc(f.cause)} · ${esc(f.target)} · <span class="mono">${mmss(f.t)}</span>${f.dupOf ? ` <span class="pill info">duplicate of ${f.dupOf}</span>` : ""}${f.from ? `<div class="note small">${esc(f.from)}</div>` : ""}` : '<span class="note">none</span>';
      const gx = (g) => g ? `<span class="pill ${g.sev === "High" ? "bad" : "warn"}">${g.sev}</span> ${esc(g.title)} · <span class="mono">${mmss(g.t)}</span>${g.dupOf ? ` <span class="pill info">duplicate of ${g.dupOf}</span>` : ""}` : '<span class="note">none</span>';
      const rows = x.rows.length ? x.rows.map((r) => `<tr><td>${fx(r.f)}</td><td>${gx(r.g)}</td><td>${r.errs.length ? r.errs.map((e) => `<span class="pill bad">${e}</span>`).join(" ") : '<span class="pill good">ok</span>'}</td></tr>`).join("") : `<tr><td colspan="3"><span class="pill good">ok</span> no finding, and none was expected</td></tr>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b>${S.id} · ${S.kind} · ${esc(S.who)} · ${S.browser}</b><span><span class="pill info">${esc(S.trap)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "right" : "wrong"}</span></span></div>
        <div class="usq-split" style="margin-top:8px"><div><div class="label">Event log (invented)</div>${log}</div><div><div class="label">Findings by ${esc(ver)} vs hand-marked</div><div class="usq-tw"><table><thead><tr><th>${esc(ver)}</th><th>Hand-marked</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div></div></div>`;
    }).join("") || '<p class="note">Every session is right for this release.</p>';
  }
  function renderStatic() {
    $("usq-custom").innerHTML = `<div class="label">Set your own analysis rules</div><div class="usq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${OLABEL[k]}<select id="usq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("usq-rules").innerHTML = `<div class="label">Invented severity rules used by the hand marks</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>An error, or a note saying a control does nothing: High.</li><li>A complaint said out loud during a test: Medium.</li><li>A slow request the user waited through: Medium. A slow request nobody waited on is not a finding.</li><li>A tester who stalls and leaves a task without a word: High.</li><li>The same control, cause and browser reported again: a duplicate of the first filing, not a new finding. Timestamps count if within ${TOL} s.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("usq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("usq-filter").onchange = () => { onlyBad = $("usq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("usq-c-" + k).onchange = () => { custom[k] = $("usq-c-" + k).value; render(); }));
    render();
  });
})();
