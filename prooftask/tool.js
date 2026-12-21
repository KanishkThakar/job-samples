/* Acceptance criteria and result record test set (demo). Six scripted buyer and supplier projects, each a log of
   agreement versions, submissions, file uploads, buyer opens and per-criterion decisions, with hard cases planted on
   purpose: a loose criterion clarified in a signed second agreement version, a delivered file replaced after the buyer
   opened it, a partial acceptance (three criteria pass, one fails), a deadline that falls at a different local time for
   each party, a delivery submitted by an agent on a person's behalf, and a plain project that closes after one round of
   changes. Each project is marked by hand with the record a correct system should hold. Each release is a set of
   record-building behaviours; the tool builds every record from the log and reports fields whose version, decision,
   timestamp or submitter does not match. Parties and deliveries are invented; the on-time and decision rules are
   simplified placeholders, not legal advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ag: agreement versions (signed: when both sides signed); subs: submissions in order. by.account is the account that
  // pressed submit, by.forWhom the person it acted for (agents only). ups: uploads for that submission, opened: file hash
  // the buyer opened before deciding, dec: per-criterion decision, ask: "changes" when the buyer asked for a resubmission.
  const PROJECTS = [
    { id: "R1", trap: "loose criterion", title: "Landing page rebuild", buyer: "Pellowin Foods", supplier: "Orrin Kale (freelance developer)",
      ag: [{ v: "v1", signed: "2026-10-01T10:00:00+00:00", deadline: "2026-10-20T18:00:00+00:00", crit: { C1: "Page loads fast", C2: "Contact form sends to the sales inbox" } },
        { v: "v2", signed: "2026-10-04T09:00:00+00:00", deadline: "2026-10-20T18:00:00+00:00", crit: { C1: "Home page loads in under 2 seconds on the agreed test device", C2: "Contact form sends to the sales inbox" } }],
      subs: [{ at: "2026-10-18T12:00:00+00:00", by: { account: "Orrin Kale" }, ups: [{ h: "9a10", at: "2026-10-18T12:00:00+00:00" }], opened: "9a10", dec: { C1: "pass", C2: "pass" } }],
      gold: { agreement: "v2", file: "9a10", decision: "accepted", onTime: "on time", by: "Orrin Kale" } },
    { id: "R2", trap: "replaced delivery", title: "Invoice export script", buyer: "Hartfen Supplies", supplier: "Quarrybit Studio",
      ag: [{ v: "v1", signed: "2026-10-02T08:00:00+00:00", deadline: "2026-10-25T17:00:00+00:00", crit: { C1: "Exports every invoice of the month to CSV", C2: "Totals match the ledger" } }],
      subs: [{ at: "2026-10-22T09:00:00+00:00", by: { account: "Quarrybit Studio" }, ups: [{ h: "9b10", at: "2026-10-22T09:00:00+00:00" }, { h: "9b11", at: "2026-10-23T15:00:00+00:00" }],
        opened: "9b10", openedAt: "2026-10-23T10:00:00+00:00", dec: { C1: "pass", C2: "pass" } }],
      gold: { agreement: "v1", file: "9b10", decision: "accepted", onTime: "on time", by: "Quarrybit Studio" } },
    { id: "R3", trap: "partial acceptance", title: "Support chatbot test pack", buyer: "Lindqvane Travel", supplier: "Ashcombe Digital",
      ag: [{ v: "v1", signed: "2026-10-05T08:00:00+00:00", deadline: "2026-11-05T17:00:00+00:00",
        crit: { C1: "Answers the 20 agreed booking questions", C2: "Hands refunds to a person", C3: "Logs every chat", C4: "Replies in under 5 seconds" } }],
      subs: [{ at: "2026-11-03T11:00:00+00:00", by: { account: "Ashcombe Digital" }, ups: [{ h: "9c10", at: "2026-11-03T11:00:00+00:00" }], opened: "9c10",
        dec: { C1: "pass", C2: "pass", C3: "pass", C4: "fail" } }],
      gold: { agreement: "v1", file: "9c10", decision: "partially accepted", onTime: "on time", by: "Ashcombe Digital" } },
    { id: "R4", trap: "time-zone deadline", title: "Stock sync integration", buyer: "Marrowby Home (UTC+05:30)", supplier: "Teodor Brisk (UTC+01:00)",
      ag: [{ v: "v1", signed: "2026-11-01T06:00:00+05:30", deadline: "2026-11-20T18:00:00+05:30", crit: { C1: "Stock levels sync every 15 minutes", C2: "Failed syncs are retried" } }],
      subs: [{ at: "2026-11-20T15:30:00+01:00", by: { account: "Teodor Brisk" }, ups: [{ h: "9d10", at: "2026-11-20T15:30:00+01:00" }], opened: "9d10", dec: { C1: "pass", C2: "pass" } }],
      gold: { agreement: "v1", file: "9d10", decision: "accepted", onTime: "late", by: "Teodor Brisk" } },
    { id: "R5", trap: "agent submission", title: "Monthly data report", buyer: "Cobbleworth Energy", supplier: "Merrin Vasko (analyst)",
      ag: [{ v: "v1", signed: "2026-11-01T09:00:00+00:00", deadline: "2026-11-30T17:00:00+00:00", crit: { C1: "Report covers all 12 sites", C2: "Charts use the agreed template" } }],
      subs: [{ at: "2026-11-28T08:00:00+00:00", by: { account: "agent report-runner-9", forWhom: "Merrin Vasko" }, ups: [{ h: "9e10", at: "2026-11-28T08:00:00+00:00" }], opened: "9e10", dec: { C1: "pass", C2: "pass" } }],
      gold: { agreement: "v1", file: "9e10", decision: "accepted", onTime: "on time", by: "agent report-runner-9 for Merrin Vasko" } },
    { id: "R6", trap: "plain project", title: "Customer support handover tests", buyer: "Tamberlo Rentals", supplier: "Northgill Works",
      ag: [{ v: "v1", signed: "2026-11-02T09:00:00+00:00", deadline: "2026-11-25T17:00:00+00:00", crit: { C1: "All 10 test cases reach human support", C2: "Handover note sent with each case" } }],
      subs: [{ at: "2026-11-15T10:00:00+00:00", by: { account: "Northgill Works" }, ups: [{ h: "9f10", at: "2026-11-15T10:00:00+00:00" }], opened: "9f10", dec: { C1: "fail", C2: "pass" }, ask: "changes" },
        { at: "2026-11-19T10:00:00+00:00", by: { account: "Northgill Works" }, ups: [{ h: "9f11", at: "2026-11-19T10:00:00+00:00" }], opened: "9f11", dec: { C1: "pass", C2: "pass" } }],
      gold: { agreement: "v1", file: "9f11", decision: "accepted", onTime: "on time", by: "Northgill Works" } },
  ];
  const FIELDS = [["agreement", "agreement version"], ["file", "delivered file"], ["decision", "decision"], ["onTime", "timestamp check"], ["by", "submitted by"]];

  const OPTIONS = {
    amend: [["first", "link the first agreement version"], ["latest", "link the latest version signed before delivery"]],
    file: [["latest", "record the latest upload"], ["reviewed", "record the file the buyer opened"]],
    decide: [["majority", "accept when most criteria pass"], ["each", "accept only when every criterion passes"]],
    time: [["local", "compare local clock times"], ["instant", "compare instants in UTC"]],
    actor: [["account", "record the account that submitted"], ["behalf", "record agent and the person it acted for"]],
  };
  const LABEL = { amend: "Clarified criteria", file: "Replaced deliveries", decide: "Partial acceptance", time: "Deadlines", actor: "Agent submissions" };
  const RELEASES = {
    "Release A": { amend: "first", file: "latest", decide: "each", time: "local", actor: "account" },
    "Release B": { amend: "latest", file: "reviewed", decide: "majority", time: "instant", actor: "behalf" },
  };
  let ver = "Release A", custom = Object.assign({}, RELEASES["Release B"]), onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const ms = (iso) => Date.parse(iso);
  const utc = (iso) => new Date(ms(iso)).toISOString().slice(0, 16).replace("T", " ") + " UTC";

  // The record builder under test.
  function buildRecord(cfg, p) {
    const s = p.subs[p.subs.length - 1];
    const signed = p.ag.filter((a) => ms(a.signed) <= ms(s.at)), ag = cfg.amend === "first" ? p.ag[0] : signed[signed.length - 1];
    const file = cfg.file === "latest" ? s.ups[s.ups.length - 1].h : s.opened;
    const vals = Object.values(s.dec), pass = vals.filter((d) => d === "pass").length;
    let decision;
    if (pass === vals.length || (cfg.decide === "majority" && pass * 2 >= vals.length)) decision = "accepted";
    else if (s.ask === "changes") decision = "changes requested";
    else decision = pass === 0 ? "rejected" : "partially accepted";
    const onTime = (cfg.time === "local" ? s.at.slice(0, 16) <= ag.deadline.slice(0, 16) : ms(s.at) <= ms(ag.deadline)) ? "on time" : "late";
    const by = cfg.actor === "behalf" && s.by.forWhom ? `${s.by.account} for ${s.by.forWhom}` : s.by.account;
    return { agreement: ag.v, file, decision, onTime, by };
  }
  function runAll(cfg) {
    const res = PROJECTS.map((p) => { const rec = buildRecord(cfg, p), bad = FIELDS.filter(([k]) => rec[k] !== p.gold[k]).map(([k]) => k); return { p, rec, bad, pass: !bad.length }; });
    const byField = {}; FIELDS.forEach(([k]) => (byField[k] = res.filter((r) => r.bad.indexOf(k) >= 0).length));
    return { res, byField, wrong: res.reduce((n, r) => n + r.bad.length, 0), passed: res.filter((r) => r.pass).length };
  }

  function stat(v, label, bad) { return `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${label}</div></div>`; }
  function render() {
    $("ptq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ptq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(cfgOf(ver)), base = runAll(RELEASES["Release A"]), f = A.byField;
    $("ptq-stats").innerHTML = stat(f.agreement + f.file, "records with the wrong agreement or file version", f.agreement + f.file) + stat(f.decision, "records with the wrong decision", f.decision)
      + stat(f.onTime, "records with the wrong on-time check", f.onTime) + stat(f.by, "records with the wrong submitter", f.by)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === PROJECTS.length ? "good" : "warn"})">${A.passed}<small> / ${PROJECTS.length}</small></div><div class="small note">records that match what happened</div></div>`;
    if (ver === "Release A") $("ptq-reg").textContent = "Release A is the baseline. A record matches when all five fields equal the hand-written record for that project.";
    else {
      const fx = A.res.filter((r, i) => r.pass && !base.res[i].pass).map((r) => r.p.id), br = A.res.filter((r, i) => !r.pass && base.res[i].pass).map((r) => r.p.id);
      $("ptq-reg").innerHTML = `Against Release A: records fixed <b>${fx.join(", ") || "none"}</b>; records broken <b>${br.join(", ") || "none"}</b>.`;
    }
    $("ptq-traps").innerHTML = `<div class="label">Projects whose record matches, by planted case</div>` + A.res.map((r) => `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${r.p.id} ${r.p.trap}</span><div class="bar" style="flex:1"><span style="width:${(100 * (FIELDS.length - r.bad.length)) / FIELDS.length}%;background:var(--${r.pass ? "good" : "bad"})"></span></div><span class="mono">${FIELDS.length - r.bad.length}/${FIELDS.length} fields</span></div>`).join("");
    $("ptq-projects").innerHTML = A.res.filter((r) => !onlyBad || !r.pass).map((r) => {
      const p = r.p, log = [];
      p.ag.forEach((a) => log.push([a.signed, `Agreement ${a.v} signed by both sides. Deadline ${a.deadline} (${utc(a.deadline)}). Criteria: ${Object.entries(a.crit).map(([k, t]) => k + " ‘" + t + "’").join("; ")}`]));
      p.subs.forEach((s, i) => {
        s.ups.forEach((u, j) => log.push([u.at, `${j ? "File replaced in" : "Submission " + (i + 1) + " by " + s.by.account + (s.by.forWhom ? " for " + s.by.forWhom : "") + ","} file ${u.h} (${utc(u.at)})`]) || (j === 0 && s.openedAt && log.push([s.openedAt, `Buyer opened file ${s.opened} (${utc(s.openedAt)})`])));
        log.push([s.at, `Buyer decision on submission ${i + 1} (file ${s.opened}): ${Object.entries(s.dec).map(([k, d]) => k + " " + d).join(", ")}${s.ask === "changes" ? "; changes requested" : ""}`]);
      });
      const rows = FIELDS.map(([k, l]) => `<tr><td>${l}</td><td class="mono">${esc(p.gold[k])}</td><td class="mono">${esc(r.rec[k])}</td><td>${r.bad.indexOf(k) < 0 ? '<span class="pill good">match</span>' : '<span class="pill bad">mismatch</span>'}</td></tr>`).join("");
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${p.id} · ${esc(p.title)}</b><span class="pill info">${p.trap}</span></div>
        <div class="meta">Buyer ${esc(p.buyer)} · Supplier ${esc(p.supplier)}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Project log</div><ul class="small" style="margin:4px 0;padding-left:18px">${log.map((x) => `<li>${esc(x[1])}</li>`).join("")}</ul></div>
        <div class="tablewrap"><table><thead><tr><th>Field</th><th>Hand-written record</th><th>${esc(ver)}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
    }).join("") || '<p class="note">Every record matches for this release.</p>';
  }
  function renderStatic() {
    $("ptq-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ptq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ptq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ptq-filter").onchange = () => { onlyBad = $("ptq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ptq-c-" + k).onchange = () => { custom[k] = $("ptq-c-" + k).value; render(); }));
    render();
  });
})();
