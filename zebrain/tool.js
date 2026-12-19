/* Activation signal test set (demo). Two synthetic organisations, each running one strategic initiative, with 14 teams
   observed for 16 weeks (weeks 18 to 33): weekly activation events per person, logged team sessions, and a diagnostic
   (baseline in week 18, follow-up in week 33). Every team has a known true state, marked by hand (moving, stuck or
   unclear, and why), and traps are planted on purpose: work done in team meetings instead of the app, one manager
   clicking through every nudge before a review, a diagnostic answered by 5 of 40, a merge and a split mid-quarter,
   a reworded survey item, Swedish summer leave, and teams that really are stuck. Analytics versions (v1.0, v2.0 and
   your own) see only the raw data and are scored on correct calls, false stuck flags, false progress and whether they
   say unclear when the data is too thin. All organisations, teams, people and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = rng(20260818);
  const W0 = 18, W1 = 33, WEEKS = Array.from({ length: W1 - W0 + 1 }, (_, i) => W0 + i);
  const HOLIDAY = [27, 28, 29, 30]; // the organisations' summer calendar (synthetic)
  const ORGS = {
    A: { name: "Fjällmark Logistik", initiative: "AI adoption", behaviors: ["Use an AI assistant for one routine task a day", "Share one prompt or workflow with the team each week", "Check AI output before it reaches a customer"], reworded: null },
    B: { name: "Kvarnhavn Energi", initiative: "Leadership development", behaviors: ["Give specific feedback every week", "Hold a 1:1 with each report every two weeks", "Ask for input before deciding"],
      reworded: { item: 1, before: "I hold a 1:1 with each of my reports every two weeks", after: "I hold a structured 1:1 with every report at least every two weeks, following the agreed template", shift: -0.9 } },
  };
  // Team designs. share = [start, end] probability a member is active in a week (linear); diag = true change in points (1 to 5 scale);
  // rr = diagnostic response rate; truth = hand mark.
  const TEAMS = [
    { id: "A1", org: "A", name: "Planning, Göteborg", size: 14, share: [0.28, 0.68], diag: 0.5, rr: 0.75, truth: "moving", trap: "Really moving", why: "More people active every month and the diagnostic is up on all three behaviors, with three in four answering." },
    { id: "A2", org: "A", name: "Warehouse, Borås", size: 22, share: [0.2, 0.18], diag: 0.0, rr: 0.75, truth: "stuck", trap: "Really stuck", why: "One in five people touch the app, nothing grows, and the diagnostic is flat with a good response rate. This team needs help." },
    { id: "A3", org: "A", name: "Customer Service", size: 16, share: [0.12, 0.13], sessions: 0.85, diag: 0.6, rr: 0.8, truth: "moving", trap: "Offline work", why: "The team practises the behaviors in a weekly team session that the lead logs (most people attend), not in the app. The diagnostic is clearly up." },
    { id: "A4", org: "A", name: "Transport Office", size: 11, share: [0.16, 0.17], spike: { week: 32, actions: 64 }, diag: 0.05, rr: 0.7, truth: "stuck", trap: "Single-user spike", why: "In week 32 the manager clicked through every nudge before a quarterly review: 64 actions by one person. Everyone else is as inactive as in May." },
    { id: "A5", org: "A", name: "Finance", size: 40, share: [0.22, 0.25], diag: 0.8, rr: 0.125, truth: "unclear", trap: "Low response rate", why: "Only 5 of 40 answered the diagnostic. A big jump from five people says little, and app activity barely moved. The honest call is unclear." },
    { id: "A6", org: "A", name: "Sales Nord", size: 12, share: [0.15, 0.15], merge: { week: 26, size: 14, share: 0.62, diagBoost: 0.9 }, diag: 0.0, rr: 0.75, truth: "stuck", trap: "Reorganisation (merge)", why: "In week 26 the active Sales Syd group was merged into this team. The trend line joins two groups: the original twelve are as stuck as in May." },
    { id: "A7", org: "A", name: "IT Support", size: 12, share: [0.24, 0.6], lateLeave: true, diag: 0.15, rr: 0.75, truth: "moving", trap: "Summer leave", why: "Activity grew from about a quarter to over half by early July. Most of the team then took four weeks of leave from week 30, later than the company calendar, so only a few people answered the week-33 diagnostic." },
    { id: "A8", org: "A", name: "HR", size: 7, share: [0.3, 0.72], diag: 0.5, rr: 0.86, truth: "moving", trap: "Really moving", why: "A small team, but nearly everyone is active by August and the diagnostic is up." },
    { id: "B1", org: "B", name: "Grid Operations", size: 18, share: [0.25, 0.62], diag: 0.5, rr: 0.72, truth: "moving", trap: "Really moving", why: "Clear growth in active people and in the diagnostic, even though one survey item was reworded." },
    { id: "B2", org: "B", name: "Field Service Norr", size: 15, share: [0.72, 0.76], diag: 0.45, rr: 0.8, truth: "moving", trap: "Changed survey wording", why: "Already highly active in May and still is. The diagnostic improved on the unchanged items; the reworded 1:1 item scores lower for everyone, which hides the gain." },
    { id: "B3", org: "B", name: "Control Room", size: 13, share: [0.12, 0.13], diag: 0.0, rr: 0.77, truth: "stuck", trap: "Really stuck", why: "Little activity, no growth, flat diagnostic with a good response rate." },
    { id: "B4", org: "B", name: "Procurement", size: 9, share: [0.3, 0.27], diag: 0.05, rr: 0.78, truth: "stuck", trap: "Really stuck", why: "A third of people active and slowly falling, diagnostic flat." },
    { id: "B5", org: "B", name: "Engineering", size: 30, share: [0.22, 0.52], split: { week: 26, keep: 15 }, diag: 0.45, rr: 0.73, truth: "moving", trap: "Reorganisation (split)", why: "Half the team moved to a new unit outside the initiative in week 26. Total activity fell with the headcount, but the people who stayed are far more active." },
    { id: "B6", org: "B", name: "Safety Office", size: 5, share: [0.3, 0.38], diag: 0.4, rr: 0.4, truth: "unclear", trap: "Too small to tell", why: "Five people, two of whom answered the diagnostic. Weekly activity swings with one person's week. Too thin to call." },
  ];

  // ---------- Generate people, weekly events, sessions and diagnostic answers ----------
  const POIS = (lam) => { let L = Math.exp(-lam), k = 0, p = 1; do { k++; p *= R(); } while (p > L); return k - 1; };
  function leaveWeeks(late) { const start = late ? 30 : HOLIDAY[0] + Math.floor(R() * 2); const len = late ? 4 : 3 + Math.floor(R() * 2); return new Set(Array.from({ length: len }, (_, i) => start + i)); }
  const PEOPLE = [], ACT = [], SESS = [], DIAG = [];
  let pid = 0;
  for (const T of TEAMS) {
    const mk = (origin, joinW, leaveW, diagShift) => {
      const p = { id: "P-9" + String(++pid).padStart(3, "0"), team: T.id, origin, from: joinW, to: leaveW, base: 2.6 + R() * 0.4, leave: leaveWeeks(T.lateLeave && R() < 0.85), mgr: false };
      PEOPLE.push(p);
      // diagnostic: baseline (week 18) and follow-up (week 33); each item 1 to 5. People on leave rarely answer.
      for (const [wave, wk] of [["baseline", W0], ["follow-up", W1]]) {
        if (wk < joinW || wk > leaveW) continue;
        if (R() > (p.leave.has(wk) ? 0.2 : 1) * T.rr) continue;
        const items = ORGS[T.org].behaviors.map((_, k) => {
          let v = p.base + (wave === "follow-up" ? diagShift : 0) + (R() - 0.5) * 0.6;
          const rw = ORGS[T.org].reworded;
          if (rw && wave === "follow-up" && k === rw.item) v += rw.shift;
          return Math.max(1, Math.min(5, Math.round(v * 2) / 2));
        });
        DIAG.push({ p: p.id, team: T.id, wave, items, wording: ORGS[T.org].reworded && wave === "follow-up" ? "v2" : "v1" });
      }
      return p;
    };
    // weekly activation: exactly round(share x available people) members are active, chosen at random
    const activate = (group, shareFn) => { for (const w of WEEKS) {
      const avail = group.filter((p) => p.from <= w && p.to >= w && !p.leave.has(w));
      const n = Math.round(shareFn(w) * avail.length);
      const order = avail.map((p) => [R(), p]).sort((a, b) => a[0] - b[0]).slice(0, n);
      for (const [, p] of order) ACT.push({ p: p.id, team: T.id, w, n: 1 + POIS(1.6) });
    } };
    const lin = (a, b) => (w) => a + (b - a) * (w - W0) / (W1 - W0);
    const members = [];
    for (let i = 0; i < T.size; i++) members.push(mk(T.id, W0, T.split && i >= T.split.keep ? T.split.week - 1 : W1, T.diag));
    activate(members, lin(T.share[0], T.share[1]));
    if (T.merge) { const g = []; for (let i = 0; i < T.merge.size; i++) g.push(mk("Sales Syd", T.merge.week, W1, T.merge.diagBoost)); activate(g, () => T.merge.share); }
    if (T.spike) { const m = members[0]; m.mgr = true; ACT.push({ p: m.id, team: T.id, w: T.spike.week, n: T.spike.actions, note: "every nudge opened and marked done in 40 minutes" }); }
    if (T.sessions) for (const w of WEEKS) { if (HOLIDAY.includes(w)) continue; const att = members.filter((m) => !m.leave.has(w) && R() < T.sessions).map((m) => m.id); SESS.push({ team: T.id, w, attendees: att, logged_by: members[1].id }); }
  }
  const byTeam = (arr, id) => arr.filter((x) => x.team === id);
  // A5 must have exactly 5 answers per wave and B6 2 per wave (hand-set response counts the hand marks quote)
  for (const [tid, n] of [["A5", 5], ["B6", 2]]) for (const wave of ["baseline", "follow-up"]) {
    const rows = DIAG.filter((d) => d.team === tid && d.wave === wave);
    while (rows.length > n) { const r = rows.pop(); DIAG.splice(DIAG.indexOf(r), 1); }
    const have = new Set(rows.map((r) => r.p));
    for (const p of PEOPLE.filter((x) => x.team === tid && !have.has(x.id))) { if (rows.length >= n) break; const T = TEAMS.find((t) => t.id === tid);
      const r = { p: p.id, team: tid, wave, items: ORGS[T.org].behaviors.map((_, k) => { let v = p.base + (wave === "follow-up" ? T.diag : 0) + (R() - 0.5) * 0.8; const rw = ORGS[T.org].reworded; if (rw && wave === "follow-up" && k === rw.item) v += rw.shift; return Math.max(1, Math.min(5, Math.round(v * 2) / 2)); }), wording: ORGS[T.org].reworded && wave === "follow-up" ? "v2" : "v1" };
      rows.push(r); DIAG.push(r); }
  }

  // ---------- Analytics versions ----------
  const V1 = { name: "v1.0", metric: "total", samePeople: false, sessions: false, skipHoliday: "none", sameWording: false, minRR: 0, combine: "either", actUp: 20, highLevel: 0, diagUp: 0.3 };
  const V2 = { name: "v2.0", metric: "share", samePeople: true, sessions: false, skipHoliday: "calendar", sameWording: true, minRR: 50, combine: "both", actUp: 20, highLevel: 60, diagUp: 0.3 };
  const TEXT = {
    "v1.0": "Compares total app actions in the last four weeks with the first four. A team is moving if actions rose 20% or the average diagnostic score rose 0.3 points; otherwise it is stuck. It uses every answer it has and the team as it stands each week.",
    "v2.0": "Uses the share of members active each week, follows the same people across reorganisations, skips the company's summer weeks (27 to 30), compares unchanged survey items only, and ignores a diagnostic wave that fewer than half the team answered. Activation counts if the share rose 20% or stays at 60% or more. Moving needs activation and diagnostic to agree; stuck needs both to be flat. If they disagree, or the diagnostic is too thin and activation is not up, it says unclear.",
  };

  function analyse(T, cfg) {
    const people = PEOPLE.filter((p) => p.team === T.id);
    const core = cfg.samePeople ? people.filter((p) => p.from <= W0 + 3 && p.to >= W1) : people;
    const coreIds = new Set(core.map((p) => p.id));
    const sess = byTeam(SESS, T.id), act = byTeam(ACT, T.id);
    // the team's own quiet weeks: active share below 40% of its median over the previous four weeks
    const rawShare = {};
    for (const w of WEEKS) { const roster = people.filter((p) => p.from <= w && p.to >= w); const a = new Set(act.filter((x) => x.w === w).map((x) => x.p)); rawShare[w] = roster.length ? roster.filter((p) => a.has(p.id)).length / roster.length : 0; }
    const quiet = new Set(WEEKS.filter((w, i) => { if (i < 4) return false; const prev = WEEKS.slice(i - 4, i).map((x) => rawShare[x]).sort((a, b) => a - b); const med = (prev[1] + prev[2]) / 2; return med > 0.05 && rawShare[w] < 0.4 * med; }));
    const skip = (w) => (cfg.skipHoliday === "calendar" && HOLIDAY.includes(w)) || (cfg.skipHoliday === "team" && (HOLIDAY.includes(w) || quiet.has(w)));
    const weekly = {};
    for (const w of WEEKS) {
      const roster = (cfg.samePeople ? core : people).filter((p) => p.from <= w && p.to >= w);
      const ids = new Set(roster.map((p) => p.id));
      const evs = act.filter((x) => x.w === w && ids.has(x.p));
      const activeIds = new Set(evs.map((x) => x.p));
      if (cfg.sessions) for (const s of sess.filter((s) => s.w === w)) for (const a of s.attendees) if (ids.has(a)) activeIds.add(a);
      const total = evs.reduce((a, x) => a + x.n, 0) + (cfg.sessions ? sess.filter((s) => s.w === w).reduce((a, s) => a + s.attendees.filter((x) => ids.has(x)).length, 0) : 0);
      weekly[w] = { roster: roster.length, active: activeIds.size, total, share: roster.length ? activeIds.size / roster.length : 0, skipped: skip(w) };
    }
    const val = (w) => (cfg.metric === "total" ? weekly[w].total : weekly[w].share);
    const elig = WEEKS.filter((w) => !weekly[w].skipped);
    const early = elig.slice(0, 4), late = elig.slice(-4);
    const avg = (ws) => ws.reduce((a, w) => a + val(w), 0) / ws.length;
    const e = avg(early), l = avg(late);
    const actChange = e > 0 ? (l / e - 1) * 100 : l > 0 ? 100 : 0;
    const lateShare = late.reduce((a, w) => a + weekly[w].share, 0) / late.length;
    const actEvidence = actChange >= cfg.actUp || (cfg.highLevel > 0 && cfg.metric === "share" && lateShare * 100 >= cfg.highLevel);
    // diagnostic
    const rw = ORGS[T.org].reworded;
    const rows = byTeam(DIAG, T.id).filter((d) => !cfg.samePeople || coreIds.has(d.p));
    const mean = (wave) => { const rs = rows.filter((d) => d.wave === wave); if (!rs.length) return { n: 0, m: null };
      const vals = rs.map((d) => { const its = d.items.filter((_, k) => !(cfg.sameWording && rw && k === rw.item)); return its.reduce((a, b) => a + b, 0) / its.length; });
      return { n: rs.length, m: vals.reduce((a, b) => a + b, 0) / vals.length }; };
    const b = mean("baseline"), f = mean("follow-up");
    const nAt = (w) => (cfg.samePeople ? core : people).filter((p) => p.from <= w && p.to >= w).length;
    const rrB = b.n / Math.max(1, nAt(W0)), rrF = f.n / Math.max(1, nAt(W1));
    const diagOk = b.n > 0 && f.n > 0 && Math.min(rrB, rrF) * 100 >= cfg.minRR;
    const diag = diagOk ? f.m - b.m : null;
    const diagUp = diag !== null && diag >= cfg.diagUp;
    let call;
    if (cfg.combine === "either") call = actEvidence || diagUp ? "moving" : "stuck";
    else if (diag === null) call = actEvidence ? "moving" : "unclear";
    else if (actEvidence && diagUp) call = "moving";
    else if (!actEvidence && !diagUp) call = "stuck";
    else call = "unclear";
    const fmtPct = (x) => (x >= 0 ? "+" : "") + Math.round(x) + "%";
    const reason = `${cfg.metric === "total" ? "Actions" : "Active share"} ${fmtPct(actChange)} (weeks ${early[0]} to ${early[early.length - 1]} vs ${late.join(", ")})${cfg.highLevel && cfg.metric === "share" ? `, late share ${Math.round(lateShare * 100)}%` : ""}; diagnostic ${diag === null ? `not used (${b.n} and ${f.n} answers, ${Math.round(Math.min(rrB, rrF) * 100)}% response)` : `${diag >= 0 ? "+" : ""}${diag.toFixed(2)} points (${b.n} and ${f.n} answers)`}.`;
    return { call, actChange, lateShare, diag, rrB, rrF, nB: b.n, nF: f.n, weekly, quiet, early, late, reason };
  }
  function run(cfg) {
    const res = TEAMS.map((T) => ({ T, a: analyse(T, cfg) }));
    let correct = 0, falseStuck = 0, falseProgress = 0, unclearRight = 0, unclearDue = 0, overHedge = 0, wrongOther = 0;
    for (const { T, a } of res) {
      if (a.call === T.truth) correct++;
      if (T.truth === "unclear") { unclearDue++; if (a.call === "unclear") unclearRight++; }
      if (a.call === "stuck" && T.truth !== "stuck") falseStuck++;
      else if (a.call === "moving" && T.truth !== "moving") falseProgress++;
      else if (a.call === "unclear" && T.truth !== "unclear") overHedge++;
    }
    return { cfg, res, correct, falseStuck, falseProgress, unclearRight, unclearDue, overHedge };
  }

  // ---------- Rendering ----------
  const S = { tab: "v1.0", custom: { ...V2, name: "Your rules" }, sel: "A3" };
  const $ = (id) => document.getElementById(id);
  const cfgNow = () => (S.tab === "v1.0" ? V1 : S.tab === "v2.0" ? V2 : S.custom);
  const pillFor = (c) => `<span class="pill ${c === "moving" ? "good" : c === "stuck" ? "bad" : "warn"}">${c}</span>`;
  function rulesHtml() {
    if (S.tab !== "Your rules") return `<div class="label">What ${S.tab} does</div><p class="small" style="margin:0">${esc(TEXT[S.tab])}</p>`;
    const c = S.custom;
    const cb = (k, t) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}" ${c[k] ? "checked" : ""}> ${t}</label>`;
    const sel = (k, t, opts) => `<label class="small" style="display:block;margin:4px 0">${t} <select data-k="${k}" style="width:auto;padding:4px 8px">${opts.map(([v, l]) => `<option value="${v}" ${String(c[k]) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    const num = (k, t, min, max, step) => `<label class="small" style="display:inline-block;margin:4px 12px 4px 0">${t} <input type="number" data-k="${k}" value="${c[k]}" min="${min}" max="${max}" step="${step || 1}" style="width:78px;padding:4px 8px"></label>`;
    return `<div class="label">Your rules (start from v2.0, change anything, the scores update)</div><div class="grid3">
      <div>${sel("metric", "Activation measure", [["total", "total actions"], ["share", "share of members active"]])}${cb("samePeople", "Follow the same people across reorganisations")}${cb("sessions", "Count attendance at logged team sessions as activity")}${sel("skipHoliday", "Summer weeks", [["none", "keep all weeks"], ["calendar", "skip the company calendar (27 to 30)"], ["team", "skip the calendar and each team's own quiet weeks"]])}</div>
      <div>${cb("sameWording", "Compare unchanged survey items only")}${num("minRR", "Ignore a wave answered by under %", 0, 100)}${num("diagUp", "Diagnostic up if ≥ points", 0, 2, 0.05)}</div>
      <div>${num("actUp", "Activation up if ≥ %", 0, 300)}${num("highLevel", "or late share ≥ % (0 = off)", 0, 100)}${sel("combine", "Combine the two signals", [["either", "moving if either is up, else stuck"], ["both", "both must agree, else unclear"]])}</div></div>`;
  }
  const stat = (label, v, sub, tone) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="small note">${sub}</div>${tone ? `<span class="pill ${tone[0]}">${tone[1]}</span>` : ""}</div>`;
  function spark(a, cfg) {
    const W = 210, H = 46, xs = (w) => 4 + ((w - W0) / (W1 - W0)) * (W - 8);
    const vals = WEEKS.map((w) => (cfg.metric === "total" ? a.weekly[w].total : a.weekly[w].share));
    const max = Math.max(1e-9, ...vals), ys = (v) => H - 4 - (v / max) * (H - 10);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" aria-hidden="true">`;
    s += `<rect x="${xs(HOLIDAY[0]) - 3}" y="0" width="${xs(HOLIDAY[3]) - xs(HOLIDAY[0]) + 6}" height="${H}" fill="#fdf1d8"/>`;
    for (const w of a.early.concat(a.late)) s += `<rect x="${xs(w) - 3}" y="${H - 3}" width="6" height="3" fill="#2f5bea"/>`;
    s += `<polyline fill="none" stroke="#17181c" stroke-width="1.6" points="${WEEKS.map((w, i) => `${xs(w).toFixed(1)},${ys(vals[i]).toFixed(1)}`).join(" ")}"/>`;
    return s + "</svg>";
  }
  function render() {
    const cfg = cfgNow(), r = run(cfg);
    $("zbn-tabs").innerHTML = ["v1.0", "v2.0", "Your rules"].map((t) => `<button data-tab="${t}" class="${t === S.tab ? "on" : ""}">${t}</button>`).join("");
    $("zbn-rules").innerHTML = rulesHtml();
    $("zbn-stats").innerHTML =
      stat("Correct calls", `${r.correct}<small> / ${TEAMS.length}</small>`, "teams where the call matches the hand mark") +
      stat("False stuck flags", `${r.falseStuck}`, "teams called stuck that are moving or unclear: a leader sent to fix the wrong team") +
      stat("False progress", `${r.falseProgress}`, "teams called moving that are stuck or unclear: movement celebrated that is not there") +
      stat("Says unclear when data is thin", `${r.unclearRight}<small> / ${r.unclearDue}</small>`, `${r.overHedge} more team${r.overHedge === 1 ? "" : "s"} called unclear although the data was enough`);
    $("zbn-grid").innerHTML = r.res.map(({ T, a }) => `<div class="case ${a.call === T.truth ? "pass" : "fail"}" data-team="${T.id}" style="cursor:pointer${S.sel === T.id ? ";outline:2px solid #2f5bea" : ""}">
      <div class="meta">${esc(ORGS[T.org].name)} · ${esc(ORGS[T.org].initiative)}</div><b>${esc(T.name)}</b> <span class="small note">${esc(T.trap)}</span>
      ${spark(a, cfg)}<div class="small">${esc(cfg.name)}: ${pillFor(a.call)} · hand mark: ${pillFor(T.truth)}</div></div>`).join("");
    renderTeam(r);
  }
  function renderTeam(r) {
    const { T, a } = r.res.find((x) => x.T.id === S.sel), cfg = r.cfg;
    const O = ORGS[T.org], people = PEOPLE.filter((p) => p.team === T.id);
    const rows = WEEKS.map((w) => { const x = a.weekly[w], raw = byTeam(ACT, T.id).filter((e) => e.w === w), top = raw.reduce((m, e) => (e.n > m ? e.n : m), 0), sess = byTeam(SESS, T.id).find((s) => s.w === w);
      return `<tr${x.skipped ? ' style="background:#fdf1d8"' : ""}><td class="mono small">${w}${x.skipped ? " (skipped)" : ""}</td><td>${x.roster}</td><td>${x.active}</td><td>${Math.round(100 * x.share)}%</td><td>${x.total}</td><td class="small">${top >= 20 ? `<span class="pill warn">one person: ${top}</span>` : top}</td><td class="small">${sess ? sess.attendees.length + " attended" : "none"}</td></tr>`; }).join("");
    const rw = O.reworded;
    $("zbn-team").innerHTML = `<div class="label">${esc(T.name)} · ${esc(O.name)} · initiative: ${esc(O.initiative)}</div>
      <div class="small">Key behaviors: ${O.behaviors.map(esc).join("; ")}.</div>
      <div class="small" style="margin:6px 0">${people.length} people in the data${T.merge ? `, ${T.merge.size} of them joined from Sales Syd in week ${T.merge.week}` : ""}${T.split ? `, ${T.size - T.split.keep} of them moved to another unit after week ${T.split.week - 1}` : ""}. Diagnostic answers: ${byTeam(DIAG, T.id).filter((d) => d.wave === "baseline").length} at baseline (week ${W0}), ${byTeam(DIAG, T.id).filter((d) => d.wave === "follow-up").length} at follow-up (week ${W1}).${rw ? ` Item 2 was reworded for the follow-up: ‘${esc(rw.before)}’ became ‘${esc(rw.after)}’.` : ""}</div>
      <div class="grid2"><div class="card"><div class="small"><b>${esc(cfg.name)} says</b> ${pillFor(a.call)}</div><div class="small" style="margin-top:4px">${esc(a.reason)}</div></div>
      <div class="card"><div class="small"><b>Hand mark</b> ${pillFor(T.truth)} <span class="note">${esc(T.trap)}</span></div><div class="small" style="margin-top:4px">${esc(T.why)}</div></div></div>
      <div class="tablewrap" style="margin-top:10px;max-height:360px;overflow-y:auto"><table><tr><th>Week</th><th>Members counted</th><th>Active</th><th>Active share</th><th>Actions</th><th>Most by one person</th><th>Team session</th></tr>${rows}</table></div>
      <div class="small note" style="margin-top:6px">Shaded rows were skipped by this version. Members counted follows this version's choice of roster.${cfg.sessions ? " Team-session attendance counts as activity here and adds one action per person attending." : ""}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("zbn-tabs").onclick = (e) => { const b = e.target.closest("button[data-tab]"); if (b) { S.tab = b.dataset.tab; render(); } };
    $("zbn-rules").onchange = (e) => { const el = e.target, k = el.dataset && el.dataset.k; if (!k) return;
      S.custom[k] = el.type === "checkbox" ? el.checked : el.type === "number" ? Math.max(+el.min || 0, Math.min(+el.max || 1e9, +el.value || 0)) : el.value; render(); };
    $("zbn-grid").onclick = (e) => { const c = e.target.closest("[data-team]"); if (c) { S.sel = c.dataset.team; render(); } };
    render();
  });
})();
