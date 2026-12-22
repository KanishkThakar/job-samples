/* Retake trimming and first-cut test set (demo). Eight invented scripted recordings, each a list of synthetic clip
   segments (take, start, length, transcript words), with hard cases planted on purpose: a sentence repeated on purpose,
   a restart halfway through a word, two takes that are each half good, a pause left in for a joke next to dead air,
   a guest name and brand word spelled three ways by speech-to-text, an accidental double sentence, four tries at one
   intro and a clean single take. Each recording is marked by hand with the segments a careful editor keeps and the
   caption spellings. A rule set (the "release") makes the first cut; the tool scores good takes removed, retakes and
   dead air left in, clipped words and caption errors. No real footage: all clips, names and words are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r2 = (v) => Math.round(v * 100) / 100;

  // S(id, take, kind, seconds, text, extra). kind: speech or pause. Start times are laid out in order.
  const S = (id, take, kind, dur, text, extra) => Object.assign({ id, take, kind, dur, text, phrase: null, rep: false, scripted: false, beat: false, clean: true, rawOff: 0, names: [] }, extra || {});
  function lay(segs) { let t = 0; segs.forEach((s) => { s.t0 = r2(t); t += s.dur; s.t1 = r2(t); }); return segs; }
  const N = (asr, gold) => ({ asr, gold });

  // keep = segment ids a careful editor keeps (hand-marked). caps = hand-marked caption spellings.
  const CASES = [
    { id: "R1", tag: "clean single take", script: ["p1", "p2"], segs: lay([S("a1", 1, "speech", 3.4, "Here is the kitchen we built last spring.", { phrase: "p1" }), S("a2", 1, "pause", 0.4, ""), S("a3", 1, "speech", 2.9, "Every shelf is within reach.", { phrase: "p2" })]), keep: ["a1", "a2", "a3"] },
    { id: "R2", tag: "repeated on purpose", script: ["p1", "p2", "p3"], segs: lay([S("b1", 1, "speech", 1.1, "It works.", { phrase: "p1" }), S("b2", 1, "speech", 1.1, "It works.", { phrase: "p2", rep: true, scripted: true }), S("b3", 1, "speech", 1.6, "It actually works.", { phrase: "p3" })]), keep: ["b1", "b2", "b3"] },
    { id: "R3", tag: "restart mid-word", script: ["p1"], segs: lay([S("c1", 1, "speech", 1.3, "Welcome to the stu-", { clean: false, rawOff: 0.14 }), S("c2", 2, "speech", 2.4, "Welcome to the studio tour.", { phrase: "p1" })]), keep: ["c2"] },
    { id: "R4", tag: "four tries, one intro", script: ["p1"], segs: lay([S("d1", 1, "speech", 1.6, "Hi, I am, hold on.", { clean: false }), S("d2", 2, "speech", 4.8, "Hi, I am Tovi and today we, sorry, let me start again from the top.", { clean: false }), S("d3", 3, "speech", 1.9, "Hi, I am Tovi and to-", { clean: false }), S("d4", 4, "speech", 3.2, "Hi, I am Tovi and today we test the blender.", { phrase: "p1" })]), keep: ["d4"] },
    { id: "R5", tag: "two half-good takes", script: ["p1", "p2"], segs: lay([S("e1", 1, "speech", 3.0, "The planner sorts, sorts your week.", { phrase: "p1", clean: false }), S("e2", 1, "speech", 1.8, "And it ships on Friday.", { phrase: "p2" }), S("e3", 2, "speech", 2.5, "The planner sorts your week.", { phrase: "p1" })]), keep: ["e3", "e2"] },
    { id: "R6", tag: "pause for the joke", script: ["p1", "p2", "p3"], segs: lay([S("f1", 1, "speech", 2.6, "I asked the new hire to fix the printer.", { phrase: "p1" }), S("f2", 1, "pause", 1.6, "", { beat: true }), S("f3", 1, "speech", 2.2, "They fixed the coffee machine.", { phrase: "p2" }), S("f4", 1, "pause", 1.3, ""), S("f5", 1, "speech", 2.0, "Anyway, the printer.", { phrase: "p3" })]), keep: ["f1", "f2", "f3", "f5"] },
    { id: "R7", tag: "guest name three ways", script: ["p1", "p2", "p3"], segs: lay([S("g1", 1, "speech", 2.8, "My guest today is Orsolia from Plum Bricks.", { phrase: "p1", names: [N("Orsolia", "Orsolya"), N("Plum Bricks", "Plumbrix")] }), S("g2", 1, "speech", 2.5, "Orsolya, how did Plumbrix start?", { phrase: "p2", names: [N("Orsolya", "Orsolya"), N("Plumbrix", "Plumbrix")] }), S("g3", 1, "speech", 1.7, "Thanks, Orsoya.", { phrase: "p3", names: [N("Orsoya", "Orsolya")] })]), keep: ["g1", "g2", "g3"] },
    { id: "R8", tag: "accidental double line", script: ["p1", "p2"], segs: lay([S("h1", 1, "speech", 1.9, "Click the blue button.", { phrase: "p1" }), S("h2", 1, "speech", 1.9, "Click the blue button.", { phrase: "p1", rep: true }), S("h3", 1, "speech", 1.5, "Then pick a size.", { phrase: "p2" })]), keep: ["h1", "h3"] }
  ];
  const GLOSSARY = ["Orsolya", "Plumbrix", "Tovi"];

  const OPTIONS = {
    take: [["splice", "Last take, plus any missing line from a clean earlier take"], ["last", "Keep only the last take"], ["longest", "Keep the longest take"]],
    repeat: [["script", "Cut a repeated line unless the script repeats it"], ["drop", "Cut every repeated line"], ["keep", "Keep repeated lines"]],
    cut: [["word", "Snap cuts to the gap between words"], ["raw", "Cut where the restart is detected"]],
    pause: [["beat", "Trim pauses of 0.8 s or more, except a marked beat"], ["trim", "Trim every pause of 0.8 s or more"], ["keep", "Keep every pause"]],
    caption: [["glossary", "Correct names from the name list"], ["first", "Use the first spelling heard for each name"], ["asr", "Keep the speech-to-text spelling"]]
  };
  const LABEL = { take: "Takes", repeat: "Repeated lines", cut: "Cut points", pause: "Pauses", caption: "Caption names" };
  const RELEASES = {
    "Release A": { take: "last", repeat: "drop", cut: "raw", pause: "trim", caption: "asr" },
    "Release B": { take: "longest", repeat: "script", cut: "word", pause: "beat", caption: "first" }
  };
  const custom = { take: "splice", repeat: "script", cut: "word", pause: "beat", caption: "glossary" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // The first cut: choose takes, handle repeats and pauses, place cuts and write captions.
  function firstCut(c, o) {
    const takes = [...new Set(c.segs.map((s) => s.take))];
    const len = (t) => c.segs.filter((s) => s.take === t).reduce((a, s) => a + s.dur, 0);
    let pick = Math.max(...takes);
    if (o.take === "longest") pick = takes.reduce((b, t) => (len(t) > len(b) ? t : b), takes[0]);
    let keep = c.segs.filter((s) => s.take === pick);
    if (o.take === "splice") for (const p of c.script) if (!keep.some((s) => s.phrase === p)) { const e = c.segs.filter((s) => s.phrase === p && s.clean && s.take !== pick).pop(); if (e) keep.push(e); }
    keep = keep.filter((s) => !(s.rep && (o.repeat === "drop" || (o.repeat === "script" && !s.scripted))));
    keep = keep.filter((s) => !(s.kind === "pause" && s.dur >= 0.8 && (o.pause === "trim" || (o.pause === "beat" && !s.beat))));
    const ids = new Set(keep.map((s) => s.id));
    // A cut lands rawOff seconds late in raw mode: if the next segment is kept, its first word is clipped.
    const clips = [];
    c.segs.forEach((s, i) => { const nx = c.segs[i + 1]; if (!ids.has(s.id) && nx && ids.has(nx.id) && o.cut === "raw" && s.rawOff > 0) clips.push({ seg: nx.id, word: nx.text.split(" ")[0], off: s.rawOff }); });
    const first = {};
    c.segs.forEach((s) => s.names.forEach((n) => { if (!(n.gold in first)) first[n.gold] = n.asr; }));
    const spell = (n) => (o.caption === "glossary" && GLOSSARY.includes(n.gold) ? n.gold : o.caption === "first" ? first[n.gold] : n.asr);
    const caps = [];
    for (const s of c.segs) if (ids.has(s.id)) s.names.forEach((n) => caps.push({ seg: s.id, out: spell(n), gold: n.gold }));
    const order = (s) => (s.phrase ? c.script.indexOf(s.phrase) * 1000 : 0) + s.t0;
    const timeline = c.segs.filter((s) => ids.has(s.id)).sort((a, b) => (a.phrase && b.phrase ? order(a) - order(b) : a.t0 - b.t0));
    return { ids, clips, caps, timeline };
  }
  function score(c, cut) {
    const gold = new Set(c.keep);
    const removed = c.segs.filter((s) => gold.has(s.id) && !cut.ids.has(s.id));
    const left = c.segs.filter((s) => !gold.has(s.id) && cut.ids.has(s.id));
    const capErr = cut.caps.filter((x) => x.out !== x.gold);
    const sum = (a) => r2(a.reduce((t, s) => t + s.dur, 0));
    return { removed, left, capErr, clipped: cut.clips.length, removedSec: sum(removed), leftSec: sum(left), rawSec: sum(c.segs), cutSec: sum(c.segs.filter((s) => cut.ids.has(s.id))), goldSec: sum(c.segs.filter((s) => gold.has(s.id))), ok: !removed.length && !left.length && !capErr.length && !cut.clips.length };
  }
  const runAll = (o) => CASES.map((c) => { const cut = firstCut(c, o); return { c, cut, s: score(c, cut) }; });
  const API = { CASES, RELEASES, OPTIONS, custom, firstCut, score, runAll, GLOSSARY };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "R3";
  function render() {
    $("cmu-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("cmu-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const tot = (f) => R.reduce((t, r) => t + f(r.s), 0), ok = R.filter((r) => r.s.ok).length;
    const st = (label, val, bad, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${bad ? "bad" : "good"}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const rem = tot((s) => s.removed.length), left = tot((s) => s.left.length), clip = tot((s) => s.clipped), cap = tot((s) => s.capErr.length);
    $("cmu-stats").innerHTML = st("Recordings cut right", ok, ok < R.length, "of " + R.length) + st("Good takes removed", rem, rem, r2(tot((s) => s.removedSec)).toFixed(1) + " s of wanted footage") + st("Retakes and dead air left in", left, left, r2(tot((s) => s.leftSec)).toFixed(1) + " s to scrub out") + st("Clipped words and caption errors", clip + " + " + cap, clip + cap, "clipped words + misspelled names");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("cmu-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("cmu-list").innerHTML = R.map((r) => { const n = r.s.removed.length + r.s.left.length + r.s.clipped + r.s.capErr.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id}</b> <span class="meta">${esc(r.c.tag)}</span><br><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : "cut right"}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, s = x.s, cut = x.cut, gold = new Set(c.keep);
    // Timeline strip: every raw segment scaled to its length, coloured by verdict.
    const bar = c.segs.map((g) => { const k = cut.ids.has(g.id), w = gold.has(g.id); const cls = k && w ? "ok" : !k && !w ? "cut" : k ? "left" : "lost"; return `<div class="cmu-seg cmu-${cls}" style="flex:${g.dur}" title="${esc(g.id)}">${esc(g.id)}</div>`; }).join("");
    const verdict = (g) => { const k = cut.ids.has(g.id), w = gold.has(g.id); return k && w ? '<span class="pill good">kept, right</span>' : !k && !w ? '<span class="pill good">cut, right</span>' : k ? '<span class="pill bad">left in</span>' : '<span class="pill bad">good take removed</span>'; };
    const capOf = (g) => { let t = g.text; cut.caps.filter((q) => q.seg === g.id).forEach((q, i) => { t = t.replace(g.names[i].asr, q.out); }); return t; };
    const rows = c.segs.map((g) => `<tr><td class="mono">${g.id}</td><td>${g.take}</td><td>${g.t0.toFixed(1)} to ${g.t1.toFixed(1)} s</td><td>${g.kind === "pause" ? "(pause " + g.dur.toFixed(1) + " s" + (g.beat ? ", marked beat" : "") + ")" : esc(cut.ids.has(g.id) ? capOf(g) : g.text)}</td><td>${verdict(g)}${cut.clips.filter((q) => q.seg === g.id).map((q) => `<div class="small">cut lands ${q.off.toFixed(2)} s into '${esc(q.word)}'</div>`).join("")}${cut.caps.filter((q) => q.seg === g.id && q.out !== q.gold).map((q) => `<div class="small">caption '${esc(q.out)}', should be '${esc(q.gold)}'</div>`).join("")}</td></tr>`).join("");
    $("cmu-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div><div class="cmu-bar">${bar}</div><p class="small">Green kept right · grey cut right · red good take removed · amber retake or dead air left in.</p>
      <div class="cmu-wrap"><table style="min-width:600px"><thead><tr><th>Seg</th><th>Take</th><th>Time</th><th>Caption</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small">Raw ${s.rawSec.toFixed(1)} s · this cut ${s.cutSec.toFixed(1)} s · hand-marked cut ${s.goldSec.toFixed(1)} s. Cut order: ${cut.timeline.map((g) => g.id).join(", ") || "none"}.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("cmu-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cmu-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cmu-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cmu-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("cmu-c-" + k).onchange = () => { custom[k] = $("cmu-c-" + k).value; render(); }));
    render();
  });
})();
