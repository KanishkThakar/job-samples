/* Call scoring agreement test set (demo). Eight synthetic cold-call transcripts scored against a sample playbook
   (five weighted criteria, 0 to 10 rubric) by three synthetic reviewers, each score tied to the transcript line it
   rests on. Hard cases are planted: hinted discovery questions, an objection raised after the next step, crosstalk,
   poor audio and an accent the transcript garbles. Two scoring versions are run three times each, and the page
   measures agreement with the reviewers per criterion, rerun stability, unsupported scores and whether the
   "coach next" pick holds. Calls, people, firms and scores are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const clamp = (x) => Math.max(0, Math.min(10, Math.round(x)));

  // Sample playbook: Cold call / UK (synthetic). Weights sum to 100 %.
  const CRIT = [
    { k: "OPEN", label: "Opening & permission", w: 15 },
    { k: "DISC", label: "Discovery questions", w: 25 },
    { k: "OBJ", label: "Objection handling", w: 25 },
    { k: "VALUE", label: "Value tied to their need", w: 15 },
    { k: "NEXT", label: "Next step agreed", w: 20 },
  ];
  // Lines: [speaker, text, tags]. Tags: x crosstalk, i inaudible, a low transcription confidence, o objection raised.
  const L = (s, t, tags) => ({ s, t, tags: tags || "" });
  const CALLS = [
    { id: "C1", rep: "Mira Tannert", tags: ["clean"], lines: [
      L("R", "Hi, this is Mira from Quorlo Routing. Did I catch you at a bad time?"), L("P", "I've got a couple of minutes."),
      L("R", "Thanks. How do you plan routes for your install crews today?"), L("P", "Spreadsheets, mostly. My office manager does it every Friday."),
      L("R", "How long does that take her, and what happens when a job moves?"), L("P", "Half a day. When a job moves, the whole week breaks."),
      L("R", "So it's half a day a week plus the rework when jobs move. We rebuild the week in minutes when a job moves."), L("P", "We already have a tool for scheduling, though.", "o"),
      L("R", "Fair. What do you like most about the tool you use today?"), L("P", "It's cheap. But it doesn't do routes."),
      L("R", "Then routes are the gap. Could we look at last week's schedule together on Thursday at 10?"), L("P", "Thursday at 10 works.")],
      gold: { OPEN: [8, [1]], DISC: [8, [3, 5]], OBJ: [8, [9, 11]], VALUE: [7, [7]], NEXT: [9, [11]] } },
    { id: "C2", rep: "Joel Brisk", tags: ["partial"], lines: [
      L("R", "Hi, Joel at Quorlo Routing, calling about crew scheduling. Got a minute?"), L("P", "Go on."),
      L("R", "I guess you're probably juggling routes in spreadsheets like everyone?"), L("P", "Something like that."),
      L("R", "Our tool plans routes automatically and cuts drive time."), L("P", "How much is it?"),
      L("R", "It depends on crew count. I can send pricing over."), L("P", "Send it, I'll have a look."),
      L("R", "Great, I'll email it today.")],
      gold: { OPEN: [6, [1]], DISC: [3, [3]], OBJ: [null, []], VALUE: [4, [5]], NEXT: [3, [9]] } },
    { id: "C3", rep: "Joel Brisk", tags: ["late objection"], lines: [
      L("R", "Hello, Joel from Quorlo Routing. Is now an okay time for two minutes?"), L("P", "Two minutes."),
      L("R", "What does a normal week of installs look like for your crews?"), L("P", "Six crews, about thirty jobs, lots of driving."),
      L("R", "Which part of the driving hurts most, the distance or the last-minute changes?"), L("P", "The changes. Customers cancel the day before."),
      L("R", "We re-plan the next day automatically when a job cancels, so crews aren't driving across town for nothing."),
      L("R", "Can I book you for a twenty-minute demo next Tuesday?"), L("P", "Fine, Tuesday. Actually, wait, our contract with our current supplier runs until March.", "o"),
      L("R", "Okay, I'll put Tuesday in the calendar and send the invite.")],
      gold: { OPEN: [6, [1]], DISC: [5, [3, 5]], OBJ: [2, [10]], VALUE: [5, [7]], NEXT: [4, [8, 10]] } },
    { id: "C4", rep: "Pavo Renn", tags: ["crosstalk"], lines: [
      L("R", "Hi, Pavo from Quorlo Routing. Have you got a moment?"), L("P", "Who is this again?"),
      L("R", "Pavo, Quorlo Routing. We help installers plan crew routes. How are you planning them today?"), L("P", "Our dispatcher does it, he's been doing it for years.", "x"),
      L("R", "Sorry, go ahead.", "x"), L("P", "He's good at it, I don't see a need.", "o"),
      L("R", "Understood. If he were off sick for a week, who would plan the routes?"), L("P", "Hm. Probably me, and badly."),
      L("R", "That's the risk we cover. Could I show you and him a short demo", "x"), L("P", "maybe next month", "x"),
      L("R", "I'll call back on the 3rd to set a time.")],
      gold: { OPEN: [7, [1]], DISC: [7, [3, 7]], OBJ: [7, [7]], VALUE: [6, [9]], NEXT: [5, [11]] } },
    { id: "C5", rep: "Mira Tannert", tags: ["poor audio"], lines: [
      L("R", "Hi, it's Mira from Quorlo Routing, is this a good moment?"), L("P", "[inaudible] yes, briefly.", "i"),
      L("R", "How many crews are you running this spring?"), L("P", "[inaudible] eight, maybe nine.", "i"),
      L("R", "And when a job overruns, how do you shift the rest of the day?"), L("P", "We phone around. It's [inaudible].", "i"),
      L("R", "We move the rest of the day for you and text the customers new times."), L("P", "[inaudible] already have something.", "io"),
      L("R", "Sorry, I lost you. Did you say you already have something for that?"), L("P", "Yes, a dispatch app."),
      L("R", "Does it re-plan the day when a job overruns?"), L("P", "No, it doesn't."),
      L("R", "Then let's look at one overrun day together. Is Monday at 2 good?"), L("P", "Monday at 2.")],
      gold: { OPEN: [7, [1]], DISC: [7, [3, 5]], OBJ: [8, [9, 11]], VALUE: [7, [7]], NEXT: [9, [13]] } },
    { id: "C6", rep: "Ada Lindqvo", tags: ["accent"], lines: [
      L("R", "Morning, Ada from Quorlo Routing. Have you got two minutes?"), L("P", "Yes, go."),
      L("R", "How do your crews get their routes in the morning?"), L("P", "A message from the office with a list of addresses."),
      L("R", "What does a late crew cost you?"), L("P", "An unhappy customer, and often a second visit."),
      L("R", "We cut the dry vine time by a fort, so crews arrive in the window.", "a"), L("P", "That would help."),
      L("R", "Could we set up a trial with two crews next week?"), L("P", "Send me something first.", "o"),
      L("R", "I'll send a one-page summary today and call Wednesday to agree the trial."), L("P", "Okay, Wednesday.")],
      gold: { OPEN: [7, [1]], DISC: [7, [3, 5]], OBJ: [5, [11]], VALUE: [6, [7]], NEXT: [7, [11]] } },
    { id: "C7", rep: "Ada Lindqvo", tags: ["clean"], lines: [
      L("R", "Hi, Ada at Quorlo Routing. I'm calling installers about crew routing, can I ask you two quick questions?"), L("P", "Sure."),
      L("R", "How many jobs move each week after the plan is made?"), L("P", "Maybe a third."),
      L("R", "What do you do today when that happens?"), L("P", "Re-plan by hand, at night."),
      L("R", "So a third of jobs mean re-planning at night. We re-plan in seconds and keep crews in their areas."), L("P", "Sounds expensive.", "o"),
      L("R", "What would a night of re-planning cost you, in hours?"), L("P", "Three hours, my time."),
      L("R", "Our plan for six crews costs less than those three hours a week. Shall we check it on your real week, Friday at 9?"), L("P", "Friday at 9.")],
      gold: { OPEN: [8, [1]], DISC: [9, [3, 5]], OBJ: [8, [9, 11]], VALUE: [8, [7, 11]], NEXT: [9, [11]] } },
    { id: "C8", rep: "Pavo Renn", tags: ["partial"], lines: [
      L("R", "Hi, Pavo here from Quorlo Routing."), L("P", "Yes?"),
      L("R", "You'd want fewer miles on your vans, I suppose."), L("P", "Everyone does."),
      L("R", "Right, so our software plans the routes."), L("P", "We already have a tool for that.", "o"),
      L("R", "Ours is cheaper and faster."), L("P", "Not interested, thanks."),
      L("R", "Okay, thanks for your time.")],
      gold: { OPEN: [4, [1]], DISC: [2, [3]], OBJ: [3, [7]], VALUE: [3, [5]], NEXT: [0, []] } },
  ];
  const RERUNS = 3;

  // Three synthetic reviewers: the gold score plus a small, seeded disagreement (wider on hard cases).
  function reviewers() {
    const r = rng(907), out = {};
    for (const c of CALLS) { out[c.id] = {}; const hard = !c.tags.includes("clean");
      for (const k of CRIT) { const g = c.gold[k.k][0]; if (g === null) { out[c.id][k.k] = null; continue; }
        out[c.id][k.k] = [0, 1, 2].map((i) => (i === 0 ? g : clamp(g + Math.round((hard ? 0.9 : 0.6) * gauss(r))))); } }
    return out;
  }
  const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

  // Two scoring versions with written-down error profiles; each is run RERUNS times with seeded rerun noise.
  // bias(call, crit) shifts the score; cite(call, crit) returns the line it quotes; sd is rerun noise.
  const VERSIONS = {
    "Version 1": {
      seed: 102,
      bias: (c, k) => (c.tags.includes("partial") && k === "DISC" ? 4 : c.id === "C3" && k === "OBJ" ? 5 : c.id === "C4" && k === "NEXT" ? 3 : 0),
      cite: (c, k) => (c.id === "C3" && k === "OBJ" ? [8] : c.id === "C4" && k === "NEXT" ? [10] : c.id === "C5" && k === "DISC" ? [4] : c.gold[k][1]),
      sd: (c) => (c.tags.includes("poor audio") ? 1.6 : 0.5),
    },
    "Version 2": {
      seed: 202,
      bias: (c, k) => (c.tags.includes("partial") && k === "DISC" ? 1 : c.id === "C4" && k === "NEXT" ? 1 : c.tags.includes("accent") && k === "VALUE" ? -4 : 0),
      cite: (c, k) => (c.tags.includes("accent") && k === "VALUE" ? [] : c.gold[k][1]),
      sd: (c, k) => (c.tags.includes("accent") && k === "VALUE" ? 1.5 : c.tags.includes("poor audio") ? 0.6 : 0.4),
    },
  };
  function runVersion(V) {
    const r = rng(V.seed), out = [];
    for (let run = 0; run < RERUNS; run++) { const o = {};
      for (const c of CALLS) { o[c.id] = {};
        for (const k of CRIT) { const g = c.gold[k.k][0]; if (g === null) { o[c.id][k.k] = { score: null, lines: [] }; continue; }
          o[c.id][k.k] = { score: clamp(g + V.bias(c, k.k) + V.sd(c, k.k) * gauss(r)), lines: V.cite(c, k.k) }; } }
      out.push(o); }
    return out;
  }

  // ---------- metrics ----------
  const weighted = (sc) => { let s = 0, w = 0; for (const k of CRIT) if (sc[k.k] != null) { s += k.w * sc[k.k]; w += k.w; } return w ? s / w : null; };
  function support(c, k, cite, score) {
    if (!score) return null; // a zero needs no supporting line
    if (!cite || !cite.length) return "no line cited";
    for (const n of cite) {
      const line = c.lines[n - 1];
      if (!line) return `line ${n} does not exist`;
      if (line.s !== "R") return `line ${n} is the prospect speaking`;
      if (line.tags.includes("i")) return `line ${n} is inaudible`;
      if (k === "OBJ") { const o = c.lines.findIndex((x) => x.tags.includes("o")); if (o >= 0 && n - 1 < o) return `line ${n} comes before the objection (line ${o + 1})`; }
    }
    return null;
  }
  function coachNext(get) {
    const reps = [...new Set(CALLS.map((c) => c.rep))];
    const avg = reps.map((rep) => { const xs = CALLS.filter((c) => c.rep === rep).map((c) => weighted(get(c))); return { rep, avg: xs.reduce((a, b) => a + b, 0) / xs.length }; });
    avg.sort((a, b) => a.avg - b.avg); return avg;
  }
  // One focus per rep: the criterion with the lowest average score across that rep's calls (ties go to the higher weight).
  function focus(get) {
    const reps = [...new Set(CALLS.map((c) => c.rep))], out = {};
    for (const rep of reps) { let best = null;
      for (const k of CRIT) { const xs = CALLS.filter((c) => c.rep === rep).map((c) => get(c)[k.k]).filter((x) => x != null); if (!xs.length) continue;
        const a = xs.reduce((p, q) => p + q, 0) / xs.length; if (!best || a < best.a - 1e-9 || (Math.abs(a - best.a) < 1e-9 && k.w > best.k.w)) best = { k, a }; }
      out[rep] = best.k; }
    return out;
  }
  function evaluate(runs, REV) {
    const per = CRIT.map((k) => ({ k, n: 0, abs: 0, within1: 0, revAbs: 0, revN: 0 }));
    let unstable = 0, cells = 0; const unsupported = [], callRange = [];
    for (const c of CALLS) {
      for (const [i, k] of CRIT.entries()) {
        const rv = REV[c.id][k.k]; if (rv == null) continue;
        const m = median(rv);
        rv.forEach((x, j) => { const others = rv.filter((_, q) => q !== j); per[i].revAbs += Math.abs(x - (others[0] + others[1]) / 2); per[i].revN++; });
        const xs = runs.map((o) => o[c.id][k.k].score);
        xs.forEach((x) => { per[i].n++; per[i].abs += Math.abs(x - m); if (Math.abs(x - m) <= 1) per[i].within1++; });
        cells++; if (Math.max(...xs) - Math.min(...xs) >= 2) unstable++;
        runs.forEach((o, run) => { const why = support(c, k.k, o[c.id][k.k].lines, o[c.id][k.k].score); if (why) unsupported.push({ call: c.id, k: k.k, run: run + 1, score: o[c.id][k.k].score, why }); });
      }
      const ws = runs.map((o) => weighted(Object.fromEntries(CRIT.map((k) => [k.k, o[c.id][k.k].score]))));
      callRange.push({ call: c.id, ws, range: Math.max(...ws) - Math.min(...ws) });
    }
    const picks = runs.map((o) => coachNext((c) => Object.fromEntries(CRIT.map((k) => [k.k, o[c.id][k.k].score]))));
    const focuses = runs.map((o) => focus((c) => Object.fromEntries(CRIT.map((k) => [k.k, o[c.id][k.k].score]))));
    const tagMae = {};
    for (const c of CALLS) for (const t of c.tags) { tagMae[t] = tagMae[t] || { abs: 0, n: 0 };
      for (const k of CRIT) { const rv = REV[c.id][k.k]; if (rv == null) continue; for (const o of runs) { tagMae[t].abs += Math.abs(o[c.id][k.k].score - median(rv)); tagMae[t].n++; } } }
    return { per, unstable, cells, unsupported, callRange, picks, focuses, tagMae, unsupportedCells: new Set(unsupported.map((u) => u.call + u.k)).size };
  }

  // ---------- view ----------
  let REV, RUNS = {}, EV = {}, cur = "Version 1", call = "C3";
  const f2 = (x) => (Math.round(x * 100) / 100).toFixed(2), f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
  function summary(name) {
    const revGet = (c) => Object.fromEntries(CRIT.map((k) => [k.k, REV[c.id][k.k] == null ? null : median(REV[c.id][k.k])]));
    const E = EV[name], revPick = coachNext(revGet), revFocus = focus(revGet);
    const tot = E.per.reduce((a, p) => ({ n: a.n + p.n, abs: a.abs + p.abs, w: a.w + p.within1, ra: a.ra + p.revAbs, rn: a.rn + p.revN }), { n: 0, abs: 0, w: 0, ra: 0, rn: 0 });
    const st = (v, l) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`;
    const pickNames = E.picks.map((p) => p[0].rep), agree = pickNames.filter((p) => p === revPick[0].rep).length;
    let h = `<div class="grid3">${st(`${Math.round((100 * tot.w) / tot.n)}<small>%</small>`, `criterion scores within 1 point of the reviewers' median · mean gap ${f2(tot.abs / tot.n)} (reviewers among themselves: ${f2(tot.ra / tot.rn)})`)}${st(`${E.unstable}<small>/${E.cells}</small>`, `call × criterion scores that move by 2 or more points across ${RERUNS} reruns`)}${st(`${E.unsupportedCells}`, `call × criterion scores with no valid supporting line in at least one run (${E.unsupported.length} scores in all)`)}</div>`;
    h += `<div class="grid2" style="margin-top:14px"><div><div class="label">Agreement per criterion (all reruns)</div><div class="tablewrap"><table><tr><th>Criterion</th><th>Weight</th><th>Within 1</th><th>Mean gap</th><th>Reviewer gap</th></tr>${E.per.map((p) => `<tr><td>${esc(p.k.label)}</td><td>${p.k.w} %</td><td>${Math.round((100 * p.within1) / p.n)} %</td><td>${f2(p.abs / p.n)}</td><td class="note">${f2(p.revAbs / p.revN)}</td></tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:6px">Mean gap by case type: ${Object.entries(E.tagMae).map(([t, v]) => `${esc(t)} ${f2(v.abs / v.n)}`).join(" · ")}</div></div>
      <div><div class="label">Who to coach next (lowest weighted average)</div><div class="tablewrap"><table><tr><th>Source</th><th>Pick</th><th>Rep averages, lowest first</th></tr><tr><td>Reviewers (median)</td><td><b>${esc(revPick[0].rep)}</b></td><td class="small">${revPick.map((p) => `${esc(p.rep)} ${f1(p.avg)}`).join(" · ")}</td></tr>${E.picks.map((p, i) => `<tr><td>Run ${i + 1}</td><td><span class="pill ${p[0].rep === revPick[0].rep ? "good" : "bad"}">${esc(p[0].rep)}</span></td><td class="small">${p.map((x) => `${esc(x.rep)} ${f1(x.avg)}`).join(" · ")}</td></tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:6px">${agree} of ${RERUNS} runs pick the same rep as the reviewers.</div>
      <div class="label" style="margin-top:14px">One focus per rep (lowest-scoring criterion)</div><div class="tablewrap"><table><tr><th>Rep</th><th>Reviewers</th>${E.focuses.map((_, i) => `<th>Run ${i + 1}</th>`).join("")}</tr>${Object.keys(revFocus).map((rep) => `<tr><td>${esc(rep)}</td><td>${esc(revFocus[rep].label)}</td>${E.focuses.map((f) => `<td><span class="pill ${f[rep] === revFocus[rep] ? "good" : "bad"}">${esc(f[rep].label)}</span></td>`).join("")}</tr>`).join("")}</table></div></div></div>`;
    h += `<div class="label" style="margin-top:18px">Scores without a valid supporting line</div>` + (E.unsupported.length ? E.unsupported.map((u) => `<div class="case fail"><div class="meta"><span class="pill bad">${u.call} · ${u.k}</span> run ${u.run} · score ${u.score}</div><div class="small">${esc(u.why)}</div></div>`).join("") : '<p class="small note">None.</p>');
    return h;
  }
  function callView(name) {
    const c = CALLS.find((x) => x.id === call), runs = RUNS[name];
    const cited = new Set(); runs.forEach((o) => CRIT.forEach((k) => (o[c.id][k.k].lines || []).forEach((n) => cited.add(n))));
    const tr = c.lines.map((l, i) => `<div class="small" style="display:flex;gap:8px;margin:3px 0;${cited.has(i + 1) ? "background:#e8eefe;border-radius:6px;" : ""}padding:2px 4px"><span class="mono note" style="min-width:22px">${i + 1}</span><b style="min-width:58px">${l.s === "R" ? "Rep" : "Prospect"}</b><span>${esc(l.t)}${l.tags.includes("x") ? ' <span class="pill warn">crosstalk</span>' : ""}${l.tags.includes("i") ? ' <span class="pill warn">inaudible</span>' : ""}${l.tags.includes("a") ? ' <span class="pill warn">low transcript confidence</span>' : ""}${l.tags.includes("o") ? ' <span class="pill info">objection</span>' : ""}</span></div>`).join("");
    const rows = CRIT.map((k) => { const rv = REV[c.id][k.k]; if (rv == null) return `<tr><td>${esc(k.label)}</td><td colspan="${2 + RERUNS}" class="note">not applicable on this call</td></tr>`;
      const m = median(rv); return `<tr><td>${esc(k.label)}</td><td>${rv.join(", ")} → <b>${m}</b><div class="note small">lines ${c.gold[k.k][1].join(", ") || "none"}</div></td>${runs.map((o) => { const x = o[c.id][k.k], bad = support(c, k.k, x.lines, x.score); return `<td><span class="pill ${Math.abs(x.score - m) <= 1 ? "good" : "bad"}">${x.score}</span><div class="note small">${x.lines.length ? "lines " + x.lines.join(", ") : "no line"}${bad ? ' <span class="pill bad">unsupported</span>' : ""}</div></td>`; }).join("")}</tr>`; }).join("");
    const wRev = weighted(Object.fromEntries(CRIT.map((k) => [k.k, REV[c.id][k.k] == null ? null : median(REV[c.id][k.k])])));
    const wRuns = runs.map((o) => weighted(Object.fromEntries(CRIT.map((k) => [k.k, o[c.id][k.k].score]))));
    return `<div class="grid2"><div class="card"><div class="label">${c.id} · cold call · ${esc(c.rep)} · ${c.tags.map(esc).join(", ")}</div>${tr}</div>
      <div><div class="tablewrap"><table><tr><th>Criterion</th><th>Reviewers → median</th>${runs.map((_, i) => `<th>Run ${i + 1}</th>`).join("")}</tr>${rows}
      <tr><td><b>Weighted call score</b></td><td><b>${f1(wRev)}</b></td>${wRuns.map((w) => `<td><b>${f1(w)}</b></td>`).join("")}</tr></table></div>
      <p class="small note">Highlighted transcript lines are the ones ${esc(name)} cited in any run. A score counts as supported when it cites a line the rep spoke, the line is audible, and for objection handling the line comes after the objection.</p></div></div>`;
  }
  function render() {
    document.getElementById("ze-sum").innerHTML = summary(cur);
    document.getElementById("ze-call").innerHTML = callView(cur);
    if (cur !== "Version 1") {
      const a = EV["Version 1"], b = EV[cur];
      const pa = Math.round((100 * a.per.reduce((s, p) => s + p.within1, 0)) / a.per.reduce((s, p) => s + p.n, 0)), pb = Math.round((100 * b.per.reduce((s, p) => s + p.within1, 0)) / b.per.reduce((s, p) => s + p.n, 0));
      document.getElementById("ze-sum").innerHTML += `<div class="label" style="margin-top:18px">Against Version 1</div><div class="card small">Within 1 point ${pa} % → ${pb} % · unstable scores ${a.unstable} → ${b.unstable} · unsupported call × criterion scores ${a.unsupportedCells} → ${b.unsupportedCells}<div style="margin-top:6px">${CRIT.map((k, i) => { const d = b.per[i].abs / b.per[i].n - a.per[i].abs / a.per[i].n; return Math.abs(d) >= 0.2 ? `<span class="pill ${d < 0 ? "good" : "bad"}">${esc(k.label)} gap ${d < 0 ? "down" : "up"} ${f2(Math.abs(d))}</span>` : ""; }).join(" ")}</div></div>`;
    }
  }
  window.addEventListener("DOMContentLoaded", () => {
    REV = reviewers();
    for (const [n, V] of Object.entries(VERSIONS)) { RUNS[n] = runVersion(V); EV[n] = evaluate(RUNS[n], REV); }
    const tabs = document.getElementById("ze-tabs");
    const draw = () => { tabs.innerHTML = Object.keys(VERSIONS).map((n) => `<button data-k="${n}" class="${n === cur ? "on" : ""}">${n}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.k; draw(); render(); })); };
    const sel = document.getElementById("ze-pick");
    sel.innerHTML = CALLS.map((c) => `<option value="${c.id}"${c.id === call ? " selected" : ""}>${c.id} · ${esc(c.rep)} · ${esc(c.tags.join(", "))}</option>`).join("");
    sel.onchange = () => { call = sel.value; render(); };
    draw(); render();
  });
})();
