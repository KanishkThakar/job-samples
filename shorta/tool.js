/* Shorts grading consistency test set (demo). Ten invented Shorts, described as structured beat lists (timing,
   on-screen line, whether anyone speaks, how much the beat stalls) rather than real video. Six pieces of content, four
   of them uploaded twice in versions that should grade the same: a re-upload with a new thumbnail, burned-in captions
   versus none, an English versus a non-English voiceover, and a clean talking-head re-encode. Plus one fast-cut Short
   with beats under a second and one music-only Short. Each Short has a synthetic retention curve, and the hand-marked
   drop is the steepest fall on that curve. Each grader release is a set of behaviours that turns a Short into four
   scores, a letter grade and a beat map; the page reports grade swings on the same content and flagged beats that miss
   the real drop. Content, curves and graders are invented. People are never scored on looks, accent, age or any
   other personal trait. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
  const f2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  const r1 = (x) => Math.round(x * 10) / 10;
  const mmss = (t) => { const s = Math.round(t * 10) / 10; const m = Math.floor(s / 60); const r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); };

  // Content: [duration s, beat kind, on-screen line, speech 1/0, true stall 0..1, music loudness dip 0..1]
  // hookDelay = seconds until the hook's payoff line; clarity and delivery are content-level reads of script and edit rhythm.
  const CONTENT = {
    desk: { name: "Desk cable tidy in 30 seconds", hookDelay: 1.2, clarity: 7.4, delivery: 7.8, why: "The demo stalls on routing the charger before the finished desk is shown.",
      beats: [[2.0, "hook", "Three cables, one clip, zero mess", 1, 0.10, 0.2], [4.0, "setup", "Here is the mess before", 1, 0.15, 0.3], [6.0, "demo", "Clip goes under the desk edge", 1, 0.20, 0.2],
        [5.0, "demo", "Route the charger first", 1, 0.65, 0.4], [7.0, "payoff", "The finished desk, side by side", 1, 0.15, 0.3], [6.0, "cta", "Clip size in the pinned comment", 1, 0.30, 0.5]] },
    bread: { name: "Three-ingredient flatbread", hookDelay: 0.8, clarity: 6.8, delivery: 7.2, why: "Ten minutes of resting dough is shown as eight static seconds.",
      beats: [[1.5, "hook", "Flour, curd, salt. That is it", 1, 0.05, 0.1], [5.0, "setup", "Mix until it stops sticking", 1, 0.20, 0.2], [8.0, "demo", "Rest it for ten minutes", 1, 0.70, 0.3],
        [6.0, "demo", "Roll thin, hot pan", 1, 0.25, 0.2], [5.0, "payoff", "Tear test", 1, 0.10, 0.4], [3.0, "cta", "Try it tonight", 1, 0.30, 0.6]] },
    chain: { name: "Bike chain back on, fast cut", hookDelay: 0.4, clarity: 7.0, delivery: 8.0, why: "A half-second shot of greasy hands with no step shown breaks the rhythm.",
      beats: [[0.6, "hook", "Chain off?", 1, 0.10, 0.1], [0.5, "cut", "Shift to the small cog", 1, 0.15, 0.2], [0.7, "cut", "Lift the derailleur", 1, 0.20, 0.1], [0.4, "cut", "", 0, 0.10, 0.3],
        [0.5, "cut", "Hook the top teeth", 1, 0.25, 0.2], [0.5, "cut", "", 0, 0.85, 0.2], [0.6, "cut", "Spin the pedal", 1, 0.20, 0.1], [0.8, "cut", "Back on", 1, 0.15, 0.2],
        [0.4, "cut", "", 0, 0.10, 0.3], [1.2, "payoff", "Ride it", 1, 0.10, 0.2], [2.0, "cta", "Save this for the roadside", 1, 0.30, 0.4]] },
    rain: { name: "Rain on a tin roof, music only", hookDelay: 1.0, clarity: 6.5, delivery: 7.0, why: "The same loop of drops repeats for six seconds with nothing new on screen.",
      beats: [[3.0, "hook", "Hour one of the monsoon", 0, 0.15, 0.2], [5.0, "build", "", 0, 0.20, 0.3], [6.0, "loop", "", 0, 0.70, 0.2], [5.0, "build", "", 0, 0.25, 0.1], [6.0, "quiet", "Still raining", 0, 0.30, 0.9]] },
    meal: { name: "Budget meal prep for five days", hookDelay: 1.0, clarity: 7.0, delivery: 7.4, why: "Prices are read out one by one over a still shot of the boxes.",
      beats: [[2.0, "hook", "Five lunches, one pot", 1, 0.10, 0.1], [6.0, "setup", "What goes in the pot", 1, 0.20, 0.2], [7.0, "demo", "Portioning into boxes", 1, 0.25, 0.3],
        [4.0, "demo", "Price per box on screen", 1, 0.75, 0.2], [6.0, "payoff", "Day five still holds up", 1, 0.20, 0.3], [3.0, "cta", "List in the description", 1, 0.30, 0.5]] },
    spice: { name: "Spice jar labels that last", hookDelay: 0.6, clarity: 8.0, delivery: 8.2, why: "The explanation of why paper labels peel runs long before any jar is shown.",
      beats: [[2.5, "hook", "Labels that survive the steam", 1, 0.10, 0.1], [6.0, "setup", "Why paper labels peel", 1, 0.55, 0.2], [5.0, "demo", "Tape, then marker, then tape", 1, 0.20, 0.3],
        [5.0, "payoff", "Six months later", 1, 0.15, 0.2], [3.0, "cta", "Which jar is next", 1, 0.25, 0.4]] }
  };

  // Uploads: the same content in different surface versions. thumb = thumbnail contrast 0..1 (0.50 is neutral).
  const VIDEOS = [
    { id: "S-9101", c: "desk", group: "Re-upload, new thumbnail", label: "original upload", thumb: 0.35, captions: false, voice: "English" },
    { id: "S-9102", c: "desk", group: "Re-upload, new thumbnail", label: "re-upload, higher-contrast thumbnail", thumb: 0.85, captions: false, voice: "English" },
    { id: "S-9103", c: "bread", group: "Captions burned in vs none", label: "no captions", thumb: 0.50, captions: false, voice: "English" },
    { id: "S-9104", c: "bread", group: "Captions burned in vs none", label: "burned-in captions", thumb: 0.50, captions: true, voice: "English" },
    { id: "S-9105", c: "chain", group: "Fast cut, beats under 1 s", label: "single upload", thumb: 0.50, captions: false, voice: "English" },
    { id: "S-9106", c: "rain", group: "Music, no speech", label: "single upload", thumb: 0.50, captions: false, voice: "none" },
    { id: "S-9107", c: "meal", group: "English vs non-English voiceover", label: "English voiceover", thumb: 0.50, captions: false, voice: "English" },
    { id: "S-9108", c: "meal", group: "English vs non-English voiceover", label: "Hindi voiceover", thumb: 0.50, captions: false, voice: "Hindi" },
    { id: "S-9109", c: "spice", group: "Clean talking head, re-encoded", label: "original encode", thumb: 0.50, captions: false, voice: "English" },
    { id: "S-9110", c: "spice", group: "Clean talking head, re-encoded", label: "lower-bitrate re-encode", thumb: 0.50, captions: false, voice: "English" }
  ];

  const beatsOf = (c) => { let t = 0; return CONTENT[c].beats.map((b, i) => { const o = { i, t: r1(t), dur: b[0], kind: b[1], line: b[2], speech: !!b[3], stall: b[4], dip: b[5] }; t += b[0]; return o; }); };
  const lengthOf = (c) => r1(CONTENT[c].beats.reduce((s, b) => s + b[0], 0));

  // Synthetic retention curve, 0.25 s steps: base loss 0.8 %/s, extra 3 %/s per second of hook delay in the first 3 s,
  // and 9 %/s per unit of stall inside each beat. The hand-marked drop is the start of the beat with the steepest fall.
  const DT = 0.25;
  function curve(c) {
    const bs = beatsOf(c), L = lengthOf(c), pts = [[0, 100]]; let r = 100, best = -1, bestT = 0;
    for (let k = 0; k * DT < L - 1e-9; k++) {
      const t = k * DT, b = bs.filter((x) => x.t <= t + 1e-9).pop();
      const rate = 0.8 + (t < 3 ? 3 * CONTENT[c].hookDelay : 0) + 9 * b.stall;
      if (rate > best + 1e-9) { best = rate; bestT = b.t; }
      r -= rate * DT; pts.push([r1((k + 1) * DT * 100) / 100, Math.round(r * 100) / 100]);
    }
    return { pts, drop: bestT, end: r };
  }

  const LETTERS = [[9, "S"], [8, "A"], [7, "B"], [6, "C"], [5, "D"]];
  const letter = (x) => { for (const [m, l] of LETTERS) if (x >= m - 1e-9) return l; return "F"; };
  const clamp = (x) => Math.max(0, Math.min(10, x));

  // Grader behaviours. The reference grader is every option set to false.
  const OPTS = [
    { k: "thumb", label: "Thumbnail", ok: "ignore the thumbnail", bad: "thumbnail contrast feeds the hook score" },
    { k: "caps", label: "Burned-in captions", ok: "read speech and frames only", bad: "captions on screen add clarity" },
    { k: "merge", label: "Short cuts", ok: "keep cuts down to 0.25 s", bad: "merge cuts under 1 s into one beat" },
    { k: "speechDel", label: "No speech", ok: "score delivery from edit rhythm", bad: "score delivery from speech pace only" },
    { k: "lang", label: "Voiceover language", ok: "language-agnostic clarity", bad: "non-English transcript falls back to 5.0" },
    { k: "audioStall", label: "Stalls when nobody speaks", ok: "read stalls from the frames", bad: "read stalls from music loudness dips" }
  ];
  const RELEASES = {
    "Grader v1": { thumb: true, caps: true, merge: true, speechDel: true, lang: true, audioStall: false },
    "Grader v2": { thumb: false, caps: false, merge: true, speechDel: false, lang: false, audioStall: true },
    "Reference": { thumb: false, caps: false, merge: false, speechDel: false, lang: false, audioStall: false }
  };

  function grade(v, o) {
    const C = CONTENT[v.c], raw = beatsOf(v.c), anySpeech = raw.some((b) => b.speech);
    let beats = raw.map((b) => ({ t: b.t, dur: b.dur, idx: [b.i], sev: (o.audioStall && !anySpeech) ? b.dip : b.stall }));
    if (o.merge) {
      const out = []; let cur = null;
      for (const b of beats) {
        if (!cur) cur = { t: b.t, dur: 0, idx: [], w: 0 };
        cur.dur += b.dur; cur.idx.push(b.idx[0]); cur.w += b.sev * b.dur;
        if (cur.dur >= 1 - 1e-9) { out.push(cur); cur = null; }
      }
      if (cur) { if (out.length) { const p = out[out.length - 1]; p.dur += cur.dur; p.idx.push(...cur.idx); p.w += cur.w; } else out.push(cur); }
      beats = out.map((m) => ({ t: m.t, dur: r1(m.dur), idx: m.idx, sev: Math.round(m.w / m.dur * 1000) / 1000 }));
    }
    const meanSev = beats.reduce((s, b) => s + b.sev * b.dur, 0) / beats.reduce((s, b) => s + b.dur, 0);
    const maxSev = Math.max(...beats.map((b) => b.sev));
    const hook = clamp(10 - 2 * C.hookDelay + (o.thumb ? 3 * (v.thumb - 0.5) : 0));
    const structure = clamp(10 - 4 * meanSev - 4 * maxSev);
    let clarity = C.clarity; if (o.caps && v.captions) clarity += 2.0; if (o.lang && v.voice !== "English" && v.voice !== "none") clarity = 5.0; clarity = clamp(clarity);
    const delivery = (o.speechDel && !anySpeech) ? 2.0 : C.delivery;
    const scores = { hook: r1(hook), structure: r1(structure), clarity: r1(clarity), delivery: r1(delivery) };
    const composite = r1(0.3 * scores.hook + 0.3 * scores.structure + 0.2 * scores.clarity + 0.2 * scores.delivery);
    const top = beats.reduce((a, b) => (b.sev > a.sev + 1e-9 ? b : a));
    const flagged = beats.filter((b) => b.sev >= 0.5).sort((a, b) => b.sev - a.sev);
    return { scores, composite, letter: letter(composite), beats, top, flagged };
  }

  const TOL_GRADE = 0.3, TOL_TIME = 0.3;
  function evaluate(o) {
    const ref = RELEASES.Reference;
    const vids = VIDEOS.map((v) => {
      const g = grade(v, o), r = grade(v, ref), cv = curve(v.c);
      const gradeOK = Math.abs(g.composite - r.composite) <= TOL_GRADE + 1e-9 && g.letter === r.letter;
      const off = r1(Math.abs(g.top.t - cv.drop));
      const dropOK = off <= TOL_TIME + 1e-9;
      const why = [];
      if (!gradeOK) why.push(`grade ${g.letter} ${f1(g.composite)} vs reference ${r.letter} ${f1(r.composite)}`);
      if (!dropOK) why.push(`top flagged beat at ${mmss(g.top.t)}, real drop at ${mmss(cv.drop)} (${f1(off)} s off)`);
      return { v, g, r, cv, gradeOK, dropOK, off, pass: gradeOK && dropOK, why };
    });
    const groups = [];
    for (const x of vids) { let G = groups.find((y) => y.name === x.v.group); if (!G) { G = { name: x.v.group, items: [] }; groups.push(G); } G.items.push(x); }
    groups.forEach((G) => {
      const cs = G.items.map((x) => x.g.composite);
      G.swing = r1(Math.max(...cs) - Math.min(...cs));
      G.letters = [...new Set(G.items.map((x) => x.g.letter))];
      G.pair = G.items.length > 1;
      G.steady = !G.pair || (G.swing <= TOL_GRADE + 1e-9 && G.letters.length === 1);
      if (!G.steady) G.items.forEach((x) => { x.pass = false; x.why.push(`same content graded ${G.items.map((y) => y.v.id + " " + y.g.letter + " " + f1(y.g.composite)).join(" and ")}, a swing of ${f1(G.swing)}`); });
    });
    const pairs = groups.filter((G) => G.pair);
    return { vids, groups, pairs,
      passing: vids.filter((x) => x.pass).length, drops: vids.filter((x) => x.dropOK).length, grades: vids.filter((x) => x.gradeOK).length,
      steady: pairs.filter((G) => G.steady).length, maxSwing: Math.max(...pairs.map((G) => G.swing)) };
  }

  // Beat map: beats as blocks shaded by grader severity, retention curve on top, real drop and grader flag as lines.
  function beatMap(x) {
    const W = 600, H = 130, L = lengthOf(x.v.c), sx = (t) => 30 + (t / L) * (W - 40);
    const minR = Math.min(...x.cv.pts.map((p) => p[1])), sy = (r) => 14 + (100 - r) / Math.max(1, 100 - minR) * 70;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Beat map and synthetic retention curve for ${esc(x.v.id)}">`;
    x.g.beats.forEach((b, i) => { s += `<rect x="${f2(sx(b.t))}" y="92" width="${f2(sx(b.t + b.dur) - sx(b.t) - 1)}" height="20" fill="${b.sev >= 0.5 ? "#d9534f" : "#9aa3b5"}" opacity="${f2(0.25 + 0.75 * b.sev)}"/>`; });
    s += `<polyline fill="none" stroke="#2f6fde" stroke-width="2" points="${x.cv.pts.map((p) => f2(sx(p[0])) + "," + f2(sy(p[1]))).join(" ")}"/>`;
    s += `<line x1="${f2(sx(x.cv.drop))}" x2="${f2(sx(x.cv.drop))}" y1="8" y2="114" stroke="#1d8a4e" stroke-width="2" stroke-dasharray="4 3"/>`;
    s += `<line x1="${f2(sx(x.g.top.t))}" x2="${f2(sx(x.g.top.t))}" y1="8" y2="114" stroke="#c0392b" stroke-width="2"/>`;
    s += `<text x="30" y="126" font-size="11" fill="#555">0:00</text><text x="${W - 10}" y="126" font-size="11" fill="#555" text-anchor="end">${mmss(L)}</text>`;
    s += `<text x="4" y="${f2(sy(100) + 4)}" font-size="10" fill="#555">100%</text><text x="4" y="${f2(sy(minR) + 4)}" font-size="10" fill="#555">${Math.round(minR)}%</text></svg>`;
    return s;
  }

  function beatTable(x) {
    const raw = beatsOf(x.v.c);
    const rows = raw.map((b) => {
      const gb = x.g.beats.find((m) => m.idx.includes(b.i));
      const merged = gb.idx.length > 1 ? `merged into ${mmss(gb.t)} beat` : "own beat";
      return `<tr><td class="mono">${mmss(b.t)}</td><td class="mono">${f1(b.dur)} s</td><td>${esc(b.kind)}</td><td>${b.line ? esc(b.line) : "(no line)"}</td><td>${b.speech ? "yes" : "no"}</td><td class="mono">${f2(b.stall)}</td><td class="mono">${f2(gb.sev)}</td><td class="small">${merged}</td></tr>`;
    }).join("");
    return `<div class="sbq-wrap"><table class="sbq-table"><thead><tr><th>Start</th><th>Length</th><th>Beat</th><th>On-screen line</th><th>Speech</th><th>True stall</th><th>Grader severity</th><th>Grader beat</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  const $ = (id) => document.getElementById(id);
  let ver = "Grader v1";
  const custom = Object.assign({}, RELEASES["Grader v2"]);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function render() {
    $("sbq-tabs").innerHTML = ["Grader v1", "Grader v2", "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    const cu = $("sbq-custom");
    cu.style.display = ver === "Custom" ? "" : "none";
    if (ver === "Custom") cu.innerHTML = `<p class="label">Build your own grader</p><div class="sbq-side">${OPTS.map((op) => `<label class="small">${esc(op.label)}<br><select data-k="${op.k}"><option value="0"${custom[op.k] ? "" : " selected"}>${esc(op.ok)}</option><option value="1"${custom[op.k] ? " selected" : ""}>${esc(op.bad)}</option></select></label>`).join("")}</div>`;
    const o = optsFor(ver), E = evaluate(o), base = evaluate(RELEASES["Grader v1"]);
    $("sbq-stats").innerHTML = [
      [`${E.passing}<small> / ${E.vids.length}</small>`, "Shorts passing both checks"],
      [`${E.steady}<small> / ${E.pairs.length}</small>`, "same-content pairs graded steadily"],
      [`${E.drops}<small> / ${E.vids.length}</small>`, "flagged beats on the real drop"],
      [`${f1(E.maxSwing)}`, "largest grade swing on one piece of content"]
    ].map(([a, b]) => `<div class="card"><div class="stat">${a}</div><div class="small">${b}</div></div>`).join("");
    if (ver !== "Grader v1") {
      const fixed = E.vids.filter((x, i) => x.pass && !base.vids[i].pass).map((x) => x.v.id), broke = E.vids.filter((x, i) => !x.pass && base.vids[i].pass).map((x) => x.v.id);
      $("sbq-reg").innerHTML = `Against Grader v1: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly failing ${broke.length ? `<span class="pill bad">${broke.join(", ")}</span>` : "none"}. Flags on the real drop went from ${base.drops} to ${E.drops}${E.vids.filter((x, i) => !x.dropOK && base.vids[i].dropOK).map((x) => ` (now missed: ${x.v.id})`).join("")}.`;
    } else $("sbq-reg").textContent = "Grader v1 is the baseline release. Switch tabs to see what each later grader fixes and breaks.";
    $("sbq-groups").innerHTML = `<p class="label">Grade swing on the same content</p><div class="sbq-wrap"><table class="sbq-table"><thead><tr><th>Hard case</th><th>Uploads</th><th>Grades</th><th>Swing</th><th>Verdict</th></tr></thead><tbody>${E.groups.map((G) => `<tr><td>${esc(G.name)}</td><td class="mono">${G.items.map((x) => x.v.id).join(", ")}</td><td class="mono">${G.items.map((x) => x.g.letter + " " + f1(x.g.composite)).join(" / ")}</td><td class="mono">${G.pair ? f1(G.swing) : "none"}</td><td>${G.pair ? (G.steady ? '<span class="pill good">steady</span>' : '<span class="pill bad">grade moved</span>') : '<span class="pill info">single upload</span>'}</td></tr>`).join("")}</tbody></table></div>`;
    const filt = $("sbq-filter").value;
    $("sbq-list").innerHTML = E.vids.filter((x) => filt === "all" || !x.pass).map((x) => {
      const C = CONTENT[x.v.c], s = x.g.scores;
      return `<div class="card sbq-case"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>${esc(x.v.id)} · ${esc(C.name)}</strong>${x.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</div>
        <p class="small">${esc(x.v.group)}: ${esc(x.v.label)}. Thumbnail contrast ${f2(x.v.thumb)}, captions ${x.v.captions ? "burned in" : "none"}, voice ${esc(x.v.voice)}, ${f1(lengthOf(x.v.c))} s, ${beatsOf(x.v.c).length} beats.</p>
        <div class="sbq-side"><div>${beatMap(x)}<p class="small">Blue: synthetic retention curve (ends at ${f1(x.cv.end)}%). Green dashed: hand-marked drop at ${mmss(x.cv.drop)}. Red: grader's top flagged beat at ${mmss(x.g.top.t)}.</p></div>
        <div><p class="mono small">Hook ${f1(s.hook)} · Struct ${f1(s.structure)} · Clarity ${f1(s.clarity)} · Deliv ${f1(s.delivery)}</p><p><span class="stat">${x.g.letter}</span> <span class="small">${f1(x.g.composite)} (reference ${x.r.letter} ${f1(x.r.composite)})</span></p>
        <p class="small"><strong>Why viewers drop:</strong> ${esc(C.why)}</p>${x.why.length ? `<p class="small">${x.why.map(esc).join("<br>")}</p>` : '<p class="small">Grade matches the reference and the top flag lands on the drop.</p>'}</div></div>
        <details><summary class="small">Beat list</summary>${beatTable(x)}</details></div>`;
    }).join("") || '<p class="note">Every Short passes with this grader.</p>';
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("sbq-tabs")) return;
    $("sbq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sbq-custom").onchange = (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-k"); if (k) { custom[k] = e.target.value === "1"; render(); } };
    $("sbq-filter").onchange = render;
    render();
  });

})();
