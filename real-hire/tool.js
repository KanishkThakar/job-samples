/* Video resume quality and transcript test set (demo). Eleven invented answers to a screening question, each modelled
   as measured recording attributes (length, speech and noise level, rotation flag, subject and background brightness,
   silence after the last word) plus a hand-checked reference transcript. No real video, faces or voices are used, and
   nothing about how a person looks or sounds is scored: only recording quality, picture clarity and transcript
   quality. Hard cases are planted on purpose: fan noise, clean recordings the transcriber gets wrong, a sideways
   phone video, a backlit room, a clip cut off mid-sentence, very short and very long clips, and clean recordings that
   should pass. Each release is a pre-publish checker plus a transcriber; it is scored on the fix list it shows the
   candidate, on whether weak transcripts go to human correction, and on word error rate by noise band.
   All data is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const QUESTION = "Screening question 2 of 3: tell us about a result you are proud of in a sales role.";
  // Measured attributes per clip (invented). dB values are levels relative to full scale; luma is 0 to 255.
  const C = [
    { id: "V01", dur: 75, speech: -20, noise: -52, rot: 0, subj: 140, bg: 120, tail: 900, trap: "clean, should pass",
      ref: "in my last role I booked forty demos a month by calling warm leads within an hour of signup",
      A: ["in my last role I booked forty demos a month by calling warm leads within an hour of signup", 0.95],
      B: ["in my last role I booked forty demos a month by calling warm leads within an hour of signup", 0.96] },
    { id: "V02", dur: 64, speech: -24, noise: -30, rot: 0, subj: 130, bg: 115, tail: 700, trap: "fan noise",
      ref: "I moved from retail into software sales and I still use the same habit of asking one more question",
      A: ["I moved from retail into soft sales and I still use the same have it asking more question", 0.62],
      B: ["I moved from retail into software sales and I still use the same habit of asking more question", 0.84] },
    { id: "V03", dur: 82, speech: -19, noise: -50, rot: 0, subj: 135, bg: 110, tail: 800, trap: "clean audio, weak transcript",
      ref: "my best quarter came after I rebuilt the pipeline report so every rep could see stalled deals each morning",
      A: ["my vest quarter came after I rebuild the pipe line report so every rap could see stall deals each morning", 0.71],
      B: ["my best quarter came after I rebuild the pipeline report so every rap could see stall deals each morning", 0.74] },
    { id: "V04", dur: 58, speech: -21, noise: -49, rot: 90, subj: 150, bg: 125, tail: 650, trap: "sideways phone video",
      ref: "I like inbound work because the first call is where you learn what the buyer actually needs",
      A: ["I like inbound work because the first call is where you learn what the buyer actually needs", 0.93],
      B: ["I like inbound work because the first call is where you learn what the buyer actually needs", 0.94] },
    { id: "V05", dur: 90, speech: -20, noise: -48, rot: 0, subj: 45, bg: 190, tail: 850, trap: "backlit",
      ref: "I covered a territory of small clinics and kept renewals high by visiting every account twice a year",
      A: ["I covered a territory of small clinics and kept renewals high by visiting every account twice a year", 0.94],
      B: ["I covered a territory of small clinics and kept renewals high by visiting every account twice a year", 0.95] },
    { id: "V06", dur: 47, speech: -22, noise: -51, rot: 0, subj: 145, bg: 120, tail: 40, trap: "cut off mid-sentence",
      ref: "the reason I want this role is that I want to own a quota and",
      A: ["the reason I want this role is that I want to own a quota and", 0.9],
      B: ["the reason I want this role is that I want to own a quota and", 0.91] },
    { id: "V07", dur: 12, speech: -21, noise: -50, rot: 0, subj: 140, bg: 118, tail: 600, trap: "very short",
      ref: "hi I am applying for the account executive role thank you",
      A: ["hi I am applying for the account executive role thank you", 0.92],
      B: ["hi I am applying for the account executive role thank you", 0.93] },
    { id: "V08", dur: 240, speech: -22, noise: -47, rot: 0, subj: 138, bg: 122, tail: 1100, trap: "very long",
      ref: "I will start with my first job and then walk through every role since then in order",
      A: ["I will start with my first job and then walk through every role since then in order", 0.91],
      B: ["I will start with my first job and then walk through every role since then in order", 0.92] },
    { id: "V09", dur: 70, speech: -14, noise: -38, rot: 0, subj: 142, bg: 126, tail: 750, trap: "clean, should pass",
      ref: "we closed our largest contract after I set up a weekly call with the buyer and their finance lead",
      A: ["we closed our largest contract after I set up a weekly call with the buyer and their finance lead", 0.9],
      B: ["we closed our largest contract after I set up a weekly call with the buyer and their finance lead", 0.92] },
    { id: "V10", dur: 66, speech: -20, noise: -50, rot: 0, subj: 70, bg: 55, tail: 720, trap: "clean, should pass",
      ref: "I tracked every lost deal in a sheet and found that pricing came up in half of them",
      A: ["I tracked every lost deal in a sheet and found that pricing came up in half of them", 0.93],
      B: ["I tracked every lost deal in a sheet and found that pricing came up in half of them", 0.94] },
    { id: "V11", dur: 73, speech: -21, noise: -39, rot: 0, subj: 136, bg: 117, tail: 680, trap: "clean audio, weak transcript",
      ref: "I asked each customer for one referral after onboarding and that became a third of my new pipeline",
      A: ["I ask each customer for one referral after on boarding and that became a third of my new pipeline", 0.77],
      B: ["I asked each customer for one referral after onboarding and that became a third of my new pipe line", 0.86] },
  ];
  const snr = (c) => c.speech - c.noise, meanLuma = (c) => Math.round(0.3 * c.subj + 0.7 * c.bg); // subject fills about 30% of the frame
  const FIX = {
    noise: "Background noise is close to your voice. Record somewhere quieter or move closer to the microphone.",
    rotate: "The video is sideways. Hold the phone the other way or rotate it before upload.",
    backlit: "A bright light behind you leaves your face in shadow. Face the window or lamp instead.",
    dark: "The picture is dark. Add a light in front of you.",
    tail: "The recording stops mid-sentence. Re-record the ending.",
    short: "The answer is under 30 seconds. Add one concrete example.",
    long: "The answer is over 3 minutes. Keep it under 3 minutes.",
    speak: "We could not understand parts of your answer. Speak more slowly and clearly.",
  };
  // Hand-marking rules for what the candidate should be asked to fix (simplified placeholders, invented thresholds).
  function goldFixes(c) {
    const f = [];
    if (snr(c) < 15) f.push("noise");
    if (c.rot === 90 || c.rot === 270) f.push("rotate");
    if (c.bg - c.subj >= 60) f.push("backlit");
    if (c.tail < 200) f.push("tail");
    if (c.dur < 30) f.push("short");
    if (c.dur > 180) f.push("long");
    return f;
  }
  const REVIEW_WER = 0.15; // transcripts worse than this need human correction before going live

  // Word error rate: word-level edit distance divided by reference length.
  function wer(ref, hyp) {
    const r = ref.toLowerCase().split(/\s+/).filter(Boolean), h = hyp.toLowerCase().split(/\s+/).filter(Boolean);
    let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
    for (let i = 1; i <= r.length; i++) {
      const cur = [i];
      for (let j = 1; j <= h.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
      prev = cur;
    }
    return { edits: prev[h.length], words: r.length, rate: prev[h.length] / r.length };
  }

  // Releases: checker behaviours plus which transcriber output they use.
  const RELEASES = {
    "Release A": { tx: "A", noise: "absolute", rotate: "skip", light: "backlight", tail: "skip", length: "check", lowconf: "blame" },
    "Release B": { tx: "B", noise: "snr", rotate: "check", light: "mean", tail: "check", length: "check", lowconf: "review" },
  };
  const OPTIONS = {
    tx: [["A", "transcriber A"], ["B", "transcriber B"]],
    noise: [["absolute", "noise louder than -40 dB"], ["snr", "voice less than 15 dB above noise"]],
    rotate: [["skip", "no rotation check"], ["check", "flag sideways video"]],
    light: [["backlight", "background 60+ brighter than subject"], ["mean", "whole frame darker than 70"]],
    tail: [["skip", "no ending check"], ["check", "flag under 200 ms after last word"]],
    length: [["skip", "no length check"], ["check", "flag under 30 s or over 3 min"]],
    lowconf: [["blame", "low confidence: ask the candidate to speak clearly"], ["review", "low confidence: send transcript to human correction"]],
  };
  const LABEL = { tx: "Transcriber", noise: "Noise rule", rotate: "Rotation", light: "Lighting rule", tail: "Clipped ending", length: "Length", lowconf: "Transcript confidence under 0.80" };
  let custom = Object.assign({}, RELEASES["Release B"]);

  function check(c, cfg) {
    const f = [];
    if (cfg.noise === "absolute" ? c.noise > -40 : snr(c) < 15) f.push("noise");
    if (cfg.rotate === "check" && (c.rot === 90 || c.rot === 270)) f.push("rotate");
    if (cfg.light === "backlight" ? c.bg - c.subj >= 60 : meanLuma(c) < 70) f.push(cfg.light === "backlight" ? "backlit" : "dark");
    if (cfg.tail === "check" && c.tail < 200) f.push("tail");
    if (cfg.length === "check" && c.dur < 30) f.push("short");
    if (cfg.length === "check" && c.dur > 180) f.push("long");
    const [hyp, conf] = c[cfg.tx], low = conf < 0.8;
    if (low && cfg.lowconf === "blame") f.push("speak");
    return { fixes: f, hyp, conf, review: low && cfg.lowconf === "review" };
  }
  function score(cfg) {
    const res = C.map((c) => {
      const out = check(c, cfg), gold = goldFixes(c), w = wer(c.ref, out.hyp), needReview = w.rate > REVIEW_WER;
      const extra = out.fixes.filter((k) => !gold.includes(k)), missing = gold.filter((k) => !out.fixes.includes(k));
      const routeOk = out.review === needReview;
      return { c, out, gold, w, needReview, extra, missing, routeOk, ok: !extra.length && !missing.length && routeOk };
    });
    const n = (f) => res.filter(f).length;
    const bands = [["voice under 15 dB above noise", (c) => snr(c) < 15], ["15 to 25 dB", (c) => snr(c) >= 15 && snr(c) < 25], ["25 dB or more", (c) => snr(c) >= 25]];
    const bandWer = (pred) => { const xs = res.filter((r) => pred(r.c)); const e = xs.reduce((s, r) => s + r.w.edits, 0), w = xs.reduce((s, r) => s + r.w.words, 0); return { clips: xs.length, edits: e, words: w, rate: w ? e / w : null }; };
    return {
      res, wrongHeld: n((r) => r.extra.length > 0), missed: n((r) => r.missing.length > 0), routeErr: n((r) => !r.routeOk), right: n((r) => r.ok),
      live: n((r) => !r.out.fixes.length), overall: bandWer(() => true),
      byNoise: bands.map(([l, p]) => [l, bandWer(p)]),
    };
  }

  // Rendering.
  const $ = (id) => document.getElementById(id);
  const pc = (v) => (v === null ? "none" : (v * 100).toFixed(1) + "%");
  let rel = "Release A", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const fixPills = (ks, gold) => ks.length ? ks.map((k) => `<span class="pill ${gold.includes(k) ? "info" : "bad"}">${k}</span>`).join(" ") : '<span class="pill good">goes live</span>';
  function werTable(title, rows) {
    return `<div class="label">${title}</div><div class="tablewrap rhz-scroll"><table><thead><tr><th>Clips</th><th>n</th><th>Word errors</th><th>WER</th></tr></thead><tbody>${rows.map(([l, g]) =>
      `<tr><td class="small">${esc(l)}</td><td class="mono">${g.clips}</td><td class="mono">${g.edits} / ${g.words}</td><td class="mono">${pc(g.rate)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function render() {
    $("rhz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("rhz-custom").style.display = rel === "Custom" ? "" : "none";
    const S = score(cfgOf(rel)), base = score(RELEASES["Release A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("rhz-stats").innerHTML = stat(S.wrongHeld, (S.wrongHeld === 1 ? "clip" : "clips") + " held for a fix not needed", S.wrongHeld) + stat(S.missed, (S.missed === 1 ? "clip" : "clips") + " missing a needed fix", S.missed)
      + stat(S.routeErr, S.routeErr === 1 ? "transcript routed wrong" : "transcripts routed wrong", S.routeErr)
      + `<div class="card"><div class="stat" style="color:var(--${S.right === C.length ? "good" : "warn"})">${S.right}<small> / ${C.length}</small></div><div class="small note">clips handled right (overall WER ${pc(S.overall.rate)})</div></div>`;
    if (rel === "Release A") $("rhz-reg").textContent = "Release A is the baseline. A clip is right when its fix list matches the hand-marked list exactly and its transcript goes to human correction only when word error rate is over 15%.";
    else {
      const fixed = S.res.filter((r, i) => r.ok && !base.res[i].ok).map((r) => r.c.id), broke = S.res.filter((r, i) => !r.ok && base.res[i].ok).map((r) => r.c.id);
      $("rhz-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("rhz-wer").innerHTML = werTable("Transcript word error rate by noise band", S.byNoise);
    $("rhz-list").innerHTML = S.res.filter((r) => !onlyBad || !r.ok).map((r) => {
      const c = r.c, notes = [];
      if (r.extra.length) notes.push(`asks for ${r.extra.join(", ")} that the hand marking does not`);
      if (r.missing.length) notes.push(`misses ${r.missing.join(", ")}`);
      if (!r.routeOk) notes.push(r.needReview ? "a weak transcript goes live without correction" : "a good transcript is sent for correction");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · ${esc(c.trap)}</b><span>${r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</span></div>
        <div class="rhz-split" style="margin-top:8px"><div><div class="label">Measured (invented)</div><div class="small mono">${c.dur} s · voice ${c.speech} dB, noise ${c.noise} dB (${snr(c)} dB apart) · rotation ${c.rot}° · subject ${c.subj}, background ${c.bg}, frame ${meanLuma(c)} · ${c.tail} ms after last word</div>
          <div class="label" style="margin-top:8px">${esc(rel)} tells the candidate</div><div>${fixPills(r.out.fixes, r.gold)}</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${r.out.fixes.map((k) => `<li>${esc(FIX[k])}</li>`).join("")}</ul>
          <div class="small note">Hand-marked: ${r.gold.length ? r.gold.join(", ") : "no fix, goes live"}</div></div>
        <div><div class="label">Transcript (confidence ${r.out.conf.toFixed(2)}, WER ${pc(r.w.rate)}, ${r.w.edits} of ${r.w.words} words)</div><div class="small">${esc(r.out.hyp)}</div>
          <div class="small note" style="margin-top:4px">Reference: ${esc(c.ref)}</div><div class="small" style="margin-top:4px">${r.out.review ? '<span class="pill info">sent to human correction</span>' : '<span class="pill">published as is</span>'} ${r.needReview ? '<span class="pill warn">needs correction</span>' : ""}</div></div></div>
        ${notes.length ? `<div class="err small" style="margin-top:6px">${esc(notes.join("; "))}.</div>` : ""}</div>`;
    }).join("") || '<p class="note">Every clip is handled right by this release.</p>';
  }
  function renderStatic() {
    $("rhz-q").innerHTML = `<div class="label">Campaign screening sequence (invented)</div><p class="small" style="margin:4px 0">${esc(QUESTION)}</p><div class="label">Hand-marking rules</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Noise: voice less than 15 dB above background noise.</li><li>Sideways: rotation flag of 90 or 270 degrees.</li><li>Backlit: background at least 60 brighter than the subject region.</li>
      <li>Clipped: under 200 ms of silence after the last word.</li><li>Length: under 30 seconds or over 3 minutes.</li><li>Transcript: over 15% word error rate goes to human correction; the candidate is never asked to change how they speak.</li></ul>`;
    $("rhz-custom").innerHTML = `<div class="label">Build your own release</div><div class="rhz-split">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rhz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("rhz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("rhz-filter").onchange = () => { onlyBad = $("rhz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("rhz-c-" + k).onchange = () => { custom[k] = $("rhz-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { C, RELEASES, score, wer, goldFixes, check }; // Node test hook
})();
