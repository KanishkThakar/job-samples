/* Lip-sync and caption timing test set (demo). Seven invented script lines with hard cases planted on purpose: numbers
   and acronyms the voice reads differently from the script, two characters talking over a fast cut, a caption edited
   by hand after the voice was made, a long word that wraps mid-caption, a scripted pause the voice skips, and two plain
   lines that should sync simply. Every line has hand-marked spoken words with timings. Each release is a set of timing
   behaviours; the tool builds its captions and mouth cues and reports caption drift, mouth-sync gaps, words split
   across captions and captions that no longer match the voice after an edit. Channels, characters and scripts are
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  // CORE START
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FPS = 25, FRAME_MS = 1000 / FPS, TOL_MS = 2 * FRAME_MS; // 2 frames at 25 fps = 80 ms
  const LINE_CHARS = 24, T0 = 200, GAP = 40, CUT_LAG = 240;
  const tokDur = (w) => 90 + 22 * w.length; // ms per spoken word, a fixed invented voice rule
  const bare = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, "");

  // Script words, optional speaker per word, readAs lexicon (how the voice says a word, marked by hand).
  const CASES = [
    { id: "L1", trap: "numbers and acronyms", channel: "Lantern Ledger", script: "At 3 AM the HQ vault held 40 bars", readAs: { "3": "three", AM: "A M", HQ: "H Q", "40": "forty" } },
    { id: "L2", trap: "fast two-character cut", channel: "Two Rooms", script: "You took the key from the drawer. I found it on the stairs.", speakers: [["Mira", 7], ["Odo", 6]] },
    { id: "L3", trap: "hand-edited caption", channel: "Old Maps Club", script: "The map was drawn in 1712", readAs: { "1712": "seventeen twelve", "1721": "seventeen twenty one" }, edit: "The map was drawn in 1721" },
    { id: "L4", trap: "long word", channel: "Wandering Shires", script: "They reached Grimblethorpeswaddlingham at dawn" },
    { id: "L5", trap: "skipped pause", channel: "Night Doors", script: "The door opened. Nobody was there.", pauseAfter: 2, pauseMs: 600 },
    { id: "L6", trap: "plain line", channel: "Quiet Orbit", script: "Stars are born inside cold clouds of gas" },
    { id: "L7", trap: "plain line", channel: "Sea Notes", script: "Every map lies a little about the sea" }
  ];

  // Voice: spoken tokens timed back to back; the voice never adds the scripted pause (that is the planted trap in L5).
  function voice(words, readAs, spk) {
    const toks = [], map = []; let t = T0;
    words.forEach((w, i) => {
      const said = ((readAs && readAs[bare(w)] !== undefined ? readAs[bare(w)] : (readAs && readAs[w.replace(/[.,]/g, "")]) || bare(w))).split(" ");
      const a = toks.length;
      said.forEach((s) => { const d = tokDur(s); toks.push({ w: s, start: t, end: t + d, spk: spk ? spk[i] : null }); t += d + GAP; });
      map.push([a, toks.length - 1]);
    });
    return { toks, map };
  }
  function speakerOf(c, words) { if (!c.speakers) return null; const out = []; c.speakers.forEach(([n, k]) => { for (let i = 0; i < k; i++) out.push(n); }); return out.slice(0, words.length); }
  function spokenForm(text, readAs) { return text.split(/\s+/).filter(Boolean).flatMap((w) => ((readAs && (readAs[bare(w)] || readAs[w.replace(/[.,]/g, "")])) || bare(w)).split(" ")); }

  // Captions: one line per cue, at most LINE_CHARS characters. "whole" gives an over-long word its own cue;
  // "break" fills the line and carries the rest of the word, with a hyphen, into the next cue.
  function buildCues(words, wrap) {
    const cues = []; let cur = null;
    const open = () => { cur = { parts: [] }; cues.push(cur); };
    const len = () => cur.parts.reduce((s, p) => s + p.text.length, 0) + Math.max(0, cur.parts.length - 1);
    words.forEach((w, i) => {
      if (!cur) open();
      const room = cur.parts.length ? LINE_CHARS - len() - 1 : LINE_CHARS;
      if (w.length <= room) { cur.parts.push({ text: w, word: i, from: 0, to: w.length }); return; }
      if (w.length <= LINE_CHARS || wrap === "whole") { open(); cur.parts.push({ text: w, word: i, from: 0, to: w.length }); if (w.length > LINE_CHARS) cur = null; return; }
      let from = 0;
      if (room >= 4) { const k = room - 1; cur.parts.push({ text: w.slice(0, k) + "-", word: i, from: 0, to: k }); from = k; }
      while (from < w.length) { open(); const k = Math.min(w.length - from, LINE_CHARS - 1); const last = from + k >= w.length; cur.parts.push({ text: w.slice(from, from + k) + (last ? "" : "-"), word: i, from, to: from + k }); from += k; }
    });
    return cues;
  }

  const OPTIONS = {
    mapping: [["one", "one script word = one spoken word"], ["aligned", "align script words to spoken words"]],
    pause: [["script", "time from the script's pauses"], ["voice", "time from the voice audio"]],
    cut: [["shots", "mouth follows the shot list"], ["turn", "mouth follows the voice turn"]],
    edit: [["caption", "edit changes the caption only"], ["revoice", "edit re-voices the line"]],
    wrap: [["whole", "long word gets its own caption"], ["break", "break long word with a hyphen"]]
  };
  const LABEL = { mapping: "Word mapping", pause: "Pauses", cut: "Speaker cuts", edit: "Hand edits", wrap: "Long words" };
  const VERSIONS = {
    "Release A": { mapping: "one", pause: "script", cut: "shots", edit: "caption", wrap: "whole" },
    "Release B": { mapping: "aligned", pause: "voice", cut: "turn", edit: "revoice", wrap: "break" }
  };

  function runCase(c, b) {
    const capText = c.edit || c.script;
    const voicedText = c.edit && b.edit === "revoice" ? c.edit : c.script;   // what the audio actually says
    const vWords = voicedText.split(/\s+/), cWords = capText.split(/\s+/);
    const V = voice(vWords, c.readAs, speakerOf(c, vWords));
    const goldCap = voice(cWords, c.readAs, null);                                 // hand-marked mapping for the caption text
    const shift = (ti) => (b.pause === "script" && c.pauseAfter !== undefined && V.map[c.pauseAfter] && ti > V.map[c.pauseAfter][1] ? c.pauseMs : 0);
    const n = V.toks.length;
    const relMap = (wi) => (b.mapping === "aligned" ? V.map[Math.min(wi, V.map.length - 1)] : [Math.min(wi, n - 1), Math.min(wi, n - 1)]);
    const trueMap = (wi) => V.map[Math.min(wi, V.map.length - 1)];
    const cues = buildCues(cWords, b.wrap).map((q) => {
      const f = q.parts[0], l = q.parts[q.parts.length - 1];
      const span = (m, p, rel) => { const s = V.toks[m[0]].start + (rel ? shift(m[0]) : 0), e = V.toks[m[1]].end + (rel ? shift(m[1]) : 0), W = cWords[p.word].length; return [Math.round(s + (e - s) * p.from / W), Math.round(s + (e - s) * p.to / W)]; };
      const rs = span(relMap(f.word), f, true)[0], re = span(relMap(l.word), l, true)[1];
      const gs = span(trueMap(f.word), f, false)[0], ge = span(trueMap(l.word), l, false)[1];
      return { text: q.parts.map((p) => p.text).join(" "), start: rs, end: re, gStart: gs, gEnd: ge, drift: Math.max(Math.abs(rs - gs), Math.abs(re - ge)), words: q.parts.map((p) => p.word) };
    });
    let split = 0; cWords.forEach((_, i) => { if (cues.filter((q) => q.words.includes(i)).length > 1) split++; });
    let turn = null; V.toks.forEach((t, i) => { if (i && t.spk !== V.toks[i - 1].spk && turn === null) turn = t.start; });
    const cutAt = turn === null ? null : b.cut === "shots" ? turn + CUT_LAG : turn;
    const mouths = V.toks.map((t, i) => {
      let on = t.start + shift(i);
      if (cutAt !== null && t.spk !== V.toks[0].spk && on < cutAt) on = cutAt;   // the speaking face is not on screen yet
      return { w: t.w, voice: t.start, mouth: on, gap: Math.abs(on - t.start), spk: t.spk };
    });
    const capSpoken = spokenForm(capText, c.readAs).join(" "), voiceSpoken = V.toks.map((t) => t.w).join(" ");
    const x = { V, cues, mouths, cutAt, turn, split, capSpoken, voiceSpoken, gold: goldCap,
      maxDrift: Math.max(...cues.map((q) => q.drift)), maxGap: Math.max(...mouths.map((m) => m.gap)), matches: capSpoken === voiceSpoken };
    x.driftOk = x.maxDrift <= TOL_MS; x.gapOk = x.maxGap <= TOL_MS; x.splitOk = split === 0;
    x.ok = x.driftOk && x.gapOk && x.splitOk && x.matches;
    return x;
  }
  function runAll(b) {
    const rows = CASES.map((c) => ({ c, x: runCase(c, b) }));
    return { rows, pass: rows.filter((r) => r.x.ok).length, drift: Math.max(...rows.map((r) => r.x.maxDrift)), gap: Math.max(...rows.map((r) => r.x.maxGap)),
      driftLines: rows.filter((r) => !r.x.driftOk).length, gapLines: rows.filter((r) => !r.x.gapOk).length, mismatch: rows.filter((r) => !r.x.matches).length, split: rows.reduce((s, r) => s + r.x.split, 0) };
  }
  // CORE END

  const $ = (id) => document.getElementById(id);
  let ver = "Release A", onlyBad = false;
  const custom = Object.assign({}, VERSIONS["Release A"]);
  const fr = (ms) => (ms / FRAME_MS).toFixed(1);
  const yes = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${esc(t)}</span>`;

  function timeline(x) {
    const end = Math.max(...x.V.toks.map((t) => t.end), ...x.cues.map((q) => q.end), ...x.mouths.map((m) => m.mouth)) + 200, W = 640, sx = (t) => 70 + (t / end) * (W - 80);
    let s = `<svg viewBox="0 0 ${W} 132" width="100%" style="background:#fbfaf6;border-radius:6px"><g font-size="10" fill="#555"><text x="4" y="30">Voice</text><text x="4" y="66">Caption</text><text x="4" y="104">Mouth</text></g>`;
    x.V.toks.forEach((t) => { s += `<rect x="${sx(t.start)}" y="18" width="${Math.max(1, sx(t.end) - sx(t.start))}" height="18" rx="3" fill="${t.spk === "Odo" ? "#c9b6e4" : "#b9d3ea"}"/><text x="${sx(t.start) + 2}" y="31" font-size="9" fill="#15171d">${esc(t.w)}</text>`; });
    x.cues.forEach((q) => { const bad = q.drift > TOL_MS; s += `<rect x="${sx(q.gStart)}" y="52" width="${sx(q.gEnd) - sx(q.gStart)}" height="20" fill="none" stroke="#888" stroke-dasharray="3 2"/><rect x="${sx(q.start)}" y="55" width="${Math.max(1, sx(q.end) - sx(q.start))}" height="14" rx="3" fill="${bad ? "#f1b7b0" : "#bfe3cc"}" opacity=".85"/>`; });
    x.mouths.forEach((m) => { s += `<line x1="${sx(m.voice)}" x2="${sx(m.mouth)}" y1="100" y2="100" stroke="#c0392b" stroke-width="${m.gap > TOL_MS ? 3 : 0}"/><circle cx="${sx(m.mouth)}" cy="100" r="3.5" fill="${m.gap > TOL_MS ? "#c0392b" : "#2e8b57"}"/>`; });
    if (x.cutAt !== null) s += `<line x1="${sx(x.cutAt)}" x2="${sx(x.cutAt)}" y1="10" y2="118" stroke="#15171d" stroke-dasharray="4 3"/><text x="${sx(x.cutAt) + 3}" y="126" font-size="9" fill="#15171d">cut to Odo</text>`;
    return s + "</svg>";
  }
  function render() {
    const b = ver === "Custom" ? custom : VERSIONS[ver];
    $("lsy-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("lsy-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(b), base = runAll(VERSIONS["Release A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("lsy-stats").innerHTML = stat(`${A.pass}<small> / ${CASES.length}</small>`, "lines in sync", A.pass < CASES.length) +
      stat(`${A.drift}<small> ms</small>`, `worst caption drift (${fr(A.drift)} frames), ${A.driftLines} lines over ${TOL_MS} ms`, A.driftLines) +
      stat(`${A.gap}<small> ms</small>`, `worst mouth-sync gap (${fr(A.gap)} frames), ${A.gapLines} lines over ${TOL_MS} ms`, A.gapLines) +
      stat(A.mismatch, "captions that no longer match the voice", A.mismatch) + stat(A.split, "words split across captions", A.split);
    if (ver === "Release A") $("lsy-reg").textContent = "Release A is the baseline for regressions.";
    else {
      const fixed = A.rows.filter((r, i) => r.x.ok && !base.rows[i].x.ok).map((r) => r.c.id), broke = A.rows.filter((r, i) => !r.x.ok && base.rows[i].x.ok).map((r) => r.c.id);
      $("lsy-reg").textContent = `Against Release A: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly broken ${broke.length ? broke.join(", ") : "none"}.`;
    }
    $("lsy-cases").innerHTML = A.rows.filter((r) => !onlyBad || !r.x.ok).map(({ c, x }) => {
      const pills = [yes(x.driftOk, `caption drift ${x.maxDrift} ms`), yes(x.gapOk, `mouth gap ${x.maxGap} ms`), x.matches ? "" : yes(false, "caption does not match voice"), x.split ? yes(false, `${x.split} word split`) : ""].join(" ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · ${esc(c.channel)}</b><span><span class="pill info">${c.trap}</span> ${pills}</span></div>
        <div class="meta">Script: ${esc(c.script)}${c.edit ? ` · caption edited by hand to: ${esc(c.edit)}` : ""}${c.pauseAfter !== undefined ? ` · script asks for a ${c.pauseMs} ms pause after word ${c.pauseAfter + 1}; the voice skips it` : ""}${c.speakers ? " · " + c.speakers.map(([n, k]) => `${n} ${k} words`).join(", ") : ""}</div>
        <div style="margin-top:8px">${timeline(x)}</div>
        <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>Caption</th><th>Shown (ms)</th><th>Voice says it (ms)</th><th>Drift</th></tr></thead><tbody>${x.cues.map((q) => `<tr><td class="mono">${esc(q.text)}</td><td>${q.start} to ${q.end}</td><td>${q.gStart} to ${q.gEnd}</td><td>${yes(q.drift <= TOL_MS, q.drift + " ms")}</td></tr>`).join("")}</tbody></table></div>
        <div class="small note" style="margin-top:4px">Voice says: <span class="mono">${esc(x.voiceSpoken)}</span>${x.matches ? "" : ` · caption reads as: <span class="mono">${esc(x.capSpoken)}</span>`}</div></div>`;
    }).join("") || '<p class="note">Every line passes for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("lsy-custom").innerHTML = `<div class="label">Build your own timing behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lsy-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lsy-rules").innerHTML = `<div class="label">Timing rules in this demo</div><p class="small" style="margin:4px 0 0">Each spoken word lasts 90 ms plus 22 ms per letter, with ${GAP} ms between words, starting at ${T0} ms. Captions are one line of at most ${LINE_CHARS} characters. A caption edge or a mouth onset more than ${TOL_MS} ms (2 frames at ${FPS} fps) away from the voice fails. A late shot list cuts ${CUT_LAG} ms after the voice turn.</p>`;
    $("lsy-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("lsy-filter").onchange = () => { onlyBad = $("lsy-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("lsy-c-" + k).onchange = () => { custom[k] = $("lsy-c-" + k).value; render(); }));
    render();
  });
})();
