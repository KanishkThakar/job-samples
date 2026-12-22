/* Transcode output regression test suite (demo). Eight invented source clips, described by their metadata, frame
   timestamps, audio clock and a sample of frame brightness, with hard cases planted on purpose: a phone clip with a
   rotation flag, a variable frame rate screen recording, twenty minutes of audio from a device whose clock runs slow,
   an odd sample rate, right-to-left captions, a clip with no audio track, a clip with an untagged colour range and a
   plain clip that should be easy. Each clip carries the expected duration, frame timing, audio offset and look. A
   simulated transcode build (the "release", a set of option defaults) processes every clip in the browser and the
   tool reports which output drifted, by how much and under which option. All clips and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r3 = (v) => Math.round(v * 1000) / 1000;
  // Frame timestamps in seconds: constant rate, or variable with seeded gaps (screen recordings).
  function frames(dur, fps, vfr, seed) {
    const t = []; if (!vfr) { for (let i = 0; i < Math.round(dur * fps); i++) t.push(i / fps); return t; }
    const R = rng(seed), gaps = [1 / 60, 1 / 30, 1 / 20, 1 / 15]; let x = 0;
    while (x < dur - 1e-9) { t.push(x); x += gaps[Math.floor(R() * gaps.length)]; }
    return t;
  }
  function luma(n, mean, seed) { const R = rng(seed), v = []; for (let i = 0; i < n; i++) v.push(Math.max(16, Math.min(235, Math.round(mean + (R() - 0.5) * 40)))); return v; }
  const S = (o) => Object.assign({ rot: 0, vfr: false, fps: 30, arate: 48000, clock: 48000, audio: true, range: "limited", captions: null }, o);
  const CASES = [
    { id: "T1", title: "Plain 1080p clip", tag: "plain clip that should be easy", src: S({ dur: 10, w: 1920, h: 1080, seed: 11, lmean: 120 }) },
    { id: "T2", title: "Phone clip, rotation flag", tag: "rotation flag", src: S({ dur: 12, w: 1920, h: 1080, rot: 90, seed: 12, lmean: 118 }) },
    { id: "T3", title: "Screen recording, variable rate", tag: "variable frame rate", src: S({ dur: 20, w: 1440, h: 900, vfr: true, fps: 0, seed: 13, lmean: 190 }) },
    { id: "T4", title: "Twenty-minute talk", tag: "long audio, slow device clock", src: S({ dur: 1200, w: 1280, h: 720, clock: 47952, seed: 14, lmean: 110 }) },
    { id: "T5", title: "Voice memo slideshow", tag: "odd sample rate", src: S({ dur: 30, w: 1280, h: 720, arate: 22050, clock: 22050, seed: 15, lmean: 130 }) },
    { id: "T6", title: "Clip with Hebrew captions", tag: "right-to-left captions", src: S({ dur: 8, w: 1080, h: 1080, seed: 16, lmean: 125, captions: [[0, 2.5, "שלום לכולם"], [2.5, 6, "Order 9071 ships today"]] }) },
    { id: "T7", title: "Silent product loop", tag: "missing audio track", src: S({ dur: 6, w: 1080, h: 1350, audio: false, seed: 17, lmean: 140 }) },
    { id: "T8", title: "Night street, untagged range", tag: "upgrade changes a default", src: S({ dur: 15, w: 1920, h: 1080, range: "untagged", seed: 18, lmean: 52 }) }
  ];
  // Expected output, marked by hand from the source: same duration, every source frame at its own time, audio ending
  // with the video, upright picture, 48000 Hz audio, captions unchanged, brightness within 2 levels.
  CASES.forEach((c) => { const s = c.src; s.t = frames(s.dur, s.fps, s.vfr, s.seed); s.y = luma(64, s.lmean, s.seed + 100);
    c.expected = { dur: s.dur, maxOffsetMs: 0, dropped: 0, audioOffset: 0, size: s.rot % 180 ? [s.h, s.w] : [s.w, s.h], arate: s.audio ? 48000 : null, captions: s.captions && s.captions.map((x) => x[2]), lmean: mean(s.y) }; });
  function mean(a) { return Math.round(a.reduce((p, q) => p + q, 0) / a.length * 100) / 100; }
  const TOL = { dur: 0.05, offsetMs: 5, audio: 0.04, luma: 2 };

  const OPTIONS = {
    rotate: [["apply", "Apply the rotation flag to the picture"], ["drop", "Copy pixels as stored, drop the flag"]],
    fpsMode: [["passthrough", "Keep source frame timestamps"], ["cfr30", "Force a constant 30 fps"]],
    clock: [["measured", "Resample audio to its measured clock"], ["nominal", "Trust the declared sample rate"]],
    arate: [["48k", "Resample audio to 48000 Hz"], ["keep", "Keep the source sample rate"]],
    bidi: [["logical", "Write caption text in logical order"], ["visual", "Reverse right-to-left text into display order"]],
    noaudio: [["optional", "Map audio only if the source has it"], ["required", "Always map one audio stream"]],
    range: [["limited", "Treat an untagged range as limited (old default)"], ["full", "Treat an untagged range as full (new default)"]]
  };
  const LABEL = { rotate: "Rotation", fpsMode: "Frame timing", clock: "Audio clock", arate: "Audio sample rate", bidi: "Caption text", noaudio: "Audio mapping", range: "Untagged colour range" };
  const RELEASES = {
    "Release A": { rotate: "drop", fpsMode: "cfr30", clock: "nominal", arate: "48k", bidi: "logical", noaudio: "required", range: "limited" },
    "Release B": { rotate: "apply", fpsMode: "passthrough", clock: "measured", arate: "48k", bidi: "logical", noaudio: "optional", range: "full" }
  };
  const custom = { rotate: "apply", fpsMode: "passthrough", clock: "measured", arate: "48k", bidi: "logical", noaudio: "optional", range: "limited" };
  const RTL = /[\u0590-\u08ff]/;

  // The simulated transcode: returns what a probe of the output file would report.
  function transcode(s, o) {
    if (!s.audio && o.noaudio === "required") return { status: "failed", error: "audio stream map matches no streams" };
    const out = { status: "success", dur: s.dur, size: s.rot && o.rotate === "drop" ? [s.w, s.h] : s.rot % 180 ? [s.h, s.w] : [s.w, s.h], upright: !s.rot || o.rotate === "apply" };
    // frame timing: each source frame, when it is first shown, or dropped
    let maxOff = 0, dropped = 0;
    if (o.fpsMode === "cfr30") {
      const ticks = Math.round(s.dur * 30), shown = new Map();
      for (let i = 0, j = 0; i < ticks; i++) { const tk = i / 30; while (j + 1 < s.t.length && s.t[j + 1] <= tk + 1e-9) j++; if (!shown.has(j)) shown.set(j, tk); }
      s.t.forEach((t, j) => { if (!shown.has(j)) dropped++; else maxOff = Math.max(maxOff, (shown.get(j) - t) * 1000); });
    }
    out.maxOffsetMs = Math.round(maxOff * 10) / 10; out.dropped = dropped; out.frames = s.t.length - dropped;
    if (s.audio) {
      const samples = s.dur * s.clock, assumed = o.clock === "measured" ? s.clock : s.arate;
      out.audioOffset = r3(samples / assumed - s.dur);
      out.arate = o.arate === "48k" ? 48000 : s.arate;
    } else { out.audioOffset = 0; out.arate = null; }
    out.captions = s.captions && s.captions.map((x) => (o.bidi === "visual" && RTL.test(x[2]) ? x[2].split("").reverse().join("") : x[2]));
    const conv = s.range === "untagged" && o.range === "full" ? (y) => Math.round(16 + y * 219 / 255) : (y) => y;
    out.lmean = mean(s.y.map(conv));
    return out;
  }
  function run(c, o) {
    const e = c.expected, x = transcode(c.src, o), problems = [], L = (k) => LABEL[k] + ": " + OPTIONS[k].find((p) => p[0] === o[k])[1].toLowerCase();
    if (x.status !== "success") { problems.push({ k: "fail", text: `Job failed (${x.error}) under ${L("noaudio")}.` }); return { ok: false, problems, x }; }
    if (Math.abs(x.dur - e.dur) > TOL.dur) problems.push({ k: "time", text: `Duration ${x.dur} s, expected ${e.dur} s.` });
    if (x.maxOffsetMs > TOL.offsetMs || x.dropped) problems.push({ k: "time", text: `Frames shown up to ${x.maxOffsetMs} ms late and ${x.dropped} of ${c.src.t.length} frames dropped (stutter) under ${L("fpsMode")}.` });
    if (Math.abs(x.audioOffset) > TOL.audio) problems.push({ k: "audio", text: `Audio ends ${Math.abs(x.audioOffset)} s ${x.audioOffset < 0 ? "before" : "after"} the video under ${L("clock")}.` });
    if (e.arate && x.arate !== e.arate) problems.push({ k: "audio", text: `Audio at ${x.arate} Hz, expected ${e.arate} Hz, under ${L("arate")}.` });
    if (x.size.join("x") !== e.size.join("x")) problems.push({ k: "look", text: `Picture ${x.size.join("x")}, expected ${e.size.join("x")} upright, under ${L("rotate")}.` });
    if (Math.abs(x.lmean - e.lmean) > TOL.luma) problems.push({ k: "look", text: `Mean brightness ${x.lmean}, expected ${e.lmean} (shift ${r3(x.lmean - e.lmean)} levels) under ${L("range")}.` });
    if (e.captions && e.captions.some((t, i) => t !== x.captions[i])) problems.push({ k: "look", text: `Caption text changed under ${L("bidi")}: ‘${x.captions.find((t, i) => t !== e.captions[i])}’.` });
    return { ok: !problems.length, problems, x };
  }
  const STATS = [
    { k: "fail", label: "Jobs that failed", sub: "no output file" },
    { k: "time", label: "Timing drift", sub: "late or dropped frames, wrong duration" },
    { k: "audio", label: "Audio drift", sub: "offset or sample rate" },
    { k: "look", label: "Look drift", sub: "rotation, brightness, captions" }
  ];
  const OK_LABEL = "Outputs that match", PASS_LABEL = "output matches", FIRST_SEL = "T3";
  function detail(c, r) {
    const s = c.src, e = c.expected, x = r.x;
    const row = (k, ex, got) => `<tr><td>${k}</td><td class="mono">${esc(ex)}</td><td class="mono">${esc(got)}</td></tr>`;
    const ok = x.status === "success";
    const rows = [
      row("Status", "success", x.status + (ok ? "" : ": " + x.error)),
      row("Duration", e.dur + " s", ok ? x.dur + " s" : "none"),
      row("Frame timing", "every frame on time", ok ? (x.dropped || x.maxOffsetMs ? `up to ${x.maxOffsetMs} ms late, ${x.dropped} dropped` : "every frame on time") : "none"),
      row("Audio offset at end", s.audio ? "0 s" : "no audio", ok ? (s.audio ? x.audioOffset + " s" : "no audio") : "none"),
      row("Audio sample rate", e.arate ? e.arate + " Hz" : "none", ok && x.arate ? x.arate + " Hz" : "none"),
      row("Picture", e.size.join("x") + " upright", ok ? x.size.join("x") + (x.upright ? " upright" : " sideways") : "none"),
      row("Mean brightness (64 samples)", String(e.lmean), ok ? String(x.lmean) : "none")
    ].concat(e.captions ? e.captions.map((t, i) => row("Caption " + (i + 1), t, ok ? x.captions[i] : "none")) : []).join("");
    return `<div class="label">${c.id} · ${esc(c.tag)}</div><p class="small">Source: ${s.w}x${s.h}${s.rot ? ", rotation flag " + s.rot : ""}, ${s.dur} s, ${s.vfr ? "variable frame rate (" + s.t.length + " frames)" : s.fps + " fps"}, ${s.audio ? "audio declared " + s.arate + " Hz" + (s.clock !== s.arate ? ", clock measured " + s.clock + " Hz" : "") : "no audio track"}${s.range === "untagged" ? ", colour range untagged" : ""}.</p><div class="fmh-wrap"><table style="min-width:480px"><thead><tr><th>Check</th><th>Expected</th><th>This release</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  const NOTE = () => "";
  const runAll = (o) => CASES.map((c) => ({ c, r: run(c, o) }));
  const count = (R, k) => R.reduce((s, x) => s + x.r.problems.filter((p) => p.k === k).length, 0);
  const API = { CASES, RELEASES, OPTIONS, custom, run, runAll, count, STATS };
  if (typeof module === "object" && module) module.exports = API;

  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  let ver = "Release A", sel = FIRST_SEL;
  function render() {
    $("fmh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("fmh-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), ok = R.filter((x) => x.r.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("fmh-stats").innerHTML = st(OK_LABEL, ok, ok === R.length ? "good" : "warn", "of " + R.length) + STATS.map((s) => { const n = count(R, s.k); return st(s.label, n, n ? "bad" : "good", s.sub); }).join("");
    const worse = R.filter((x, i) => !x.r.ok && A[i].r.ok).map((x) => x.c.id), better = R.filter((x, i) => x.r.ok && !A[i].r.ok).map((x) => x.c.id);
    $("fmh-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("fmh-reg").textContent += NOTE(R);
    $("fmh-list").innerHTML = R.map((x) => { const n = x.r.problems.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${x.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.c.id} ${esc(x.c.title)}</b><div class="meta">${esc(x.c.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : PASS_LABEL}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel);
    $("fmh-detail").innerHTML = detail(x.c, x.r, optsFor(ver)) + (x.r.problems.length ? `<div class="label" style="margin-top:10px">Problems</div><ul class="small">${x.r.problems.map((p) => `<li>${esc(p.text)}</li>`).join("")}</ul>` : `<p class="small"><span class="pill good">${PASS_LABEL}</span></p>`);
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    if (!$("fmh-tabs")) return;
    $("fmh-custom").innerHTML = `<div class="label">Build your own release (starts from the settings that get every case right)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(LABEL[k])}<select id="fmh-c-${k}" style="display:block;width:100%;max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("fmh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("fmh-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("fmh-c-" + k).onchange = () => { custom[k] = $("fmh-c-" + k).value; render(); }));
    render();
  });
})();
