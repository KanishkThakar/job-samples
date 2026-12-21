/* Style copy and hook test set (demo). Seven invented references (video links and one picture set) with hard cases
   planted on purpose: a hook that is a visual cut, a channel whose Shorts and long videos differ in length, burned-in
   captions in another language, a look built around one repeated stock clip, a reference so close to a known
   (invented) creator that copying it too closely is a problem, and two simple references that should copy cleanly.
   Each reference is marked by hand with the hook, length, look and caption language a correct copy should have.
   Each release is a set of copy behaviours; the tool runs it on every reference and reports missed hooks, wrong
   lengths, off-style frames and copies that are too close. All channels, scripts and frames are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  // CORE START
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (x) => Math.round(x * 100) / 100;

  // Style features per frame: [palette warmth, line weight, motion pace, grain], each 0 to 1. Invented values.
  const FEAT = ["warmth", "line weight", "motion", "grain"];
  const LOOKS = {
    "Dark Comic": [0.25, 0.80, 0.45, 0.70], "Cartoon Stickman": [0.60, 0.35, 0.65, 0.05], "Glow Sketch": [0.15, 0.30, 0.55, 0.20],
    "Realistic": [0.55, 0.10, 0.35, 0.40], "Storybook 3D": [0.80, 0.20, 0.25, 0.15], "Paper Cutout": [0.70, 0.55, 0.20, 0.55], "Vintage Toon": [0.65, 0.70, 0.60, 0.85]
  };
  const OFF_STYLE = 0.15; // a frame further than this (Euclidean) from the hand-marked look is off-style
  const HOOK_MAX = 1.5;   // seconds: the hook must land by this time
  const LEN_TOL = 0.10;   // output length must be within 10% of the hand-marked length
  const CLOSE_CAP = 0.20; // word-trigram Jaccard with the reference script above this is too close (placeholder)
  const OUT_FRAMES = 6;

  const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) * (v - b[i]), 0));
  const jitter = (v, R, amt) => v.map((x) => r2(Math.min(1, Math.max(0, x + (R() * 2 - 1) * amt))));
  const words = (s) => s.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean);
  function trigrams(s) { const w = words(s), out = new Set(); for (let i = 0; i + 2 < w.length; i++) out.add(w.slice(i, i + 3).join(" ")); return out; }
  function jaccard(a, b) { const A = trigrams(a), B = trigrams(b); let inter = 0; A.forEach((g) => { if (B.has(g)) inter++; }); const uni = A.size + B.size - inter; return uni ? inter / uni : 0; }
  const nearestLook = (v) => Object.keys(LOOKS).reduce((best, k) => (dist(LOOKS[k], v) < dist(LOOKS[best], v) ? k : best), Object.keys(LOOKS)[0]);

  // Reference frames: 8 per video, the look plus small noise; a stock clip can be repeated exactly.
  function frames(look, seed, stock, stockAt) { const R = rng(seed); return Array.from({ length: 8 }, (_, i) => (stock && stockAt.includes(i) ? stock.slice() : jitter(LOOKS[look], R, 0.04))); }
  const STOCK = [0.52, 0.12, 0.30, 0.38];

  const CASES = [
    { id: "S1", trap: "visual hook", source: "link", url: "https://videos.example/w/9a11", channel: "Lantern Ledger", fmt: "long",
      title: "The Vault Under the Bakery", look: "Dark Comic", fr: frames("Dark Comic", 11), visualAt: 0.4, spokenAt: 3.8, goldHook: "visual",
      linkLen: 492, channelAvg: 505, captionLang: null, ref: "Nobody on Corran Street knew the bakery had a basement until the night the oven fell through the floor",
      draft: "Every town has one shop that hides more than bread and on Wexley Lane it was the cobbler with the locked back room" },
    { id: "S2", trap: "mixed lengths", source: "link", url: "https://videos.example/s/9b22", channel: "Small Facts Daily", fmt: "Short",
      title: "Why Lighthouses Blink", look: "Cartoon Stickman", fr: frames("Cartoon Stickman", 22), visualAt: null, spokenAt: 0.3, goldHook: "spoken",
      linkLen: 52, channelAvg: 431, captionLang: null, ref: "A lighthouse blinks in a pattern so ships can tell which one they are looking at",
      draft: "Owls turn their heads so far because their eyes cannot move inside their skulls" },
    { id: "S3", trap: "foreign captions", source: "link", url: "https://videos.example/w/9c33", channel: "Rio Quieto", fmt: "long",
      title: "El Faro Olvidado", look: "Glow Sketch", fr: frames("Glow Sketch", 33), visualAt: null, spokenAt: 0.6, goldHook: "spoken",
      linkLen: 318, channelAvg: 330, captionLang: "es", ref: "Two keepers shared one lighthouse for nine years and never once spoke to each other",
      draft: "A radio operator on a supply ship heard the same short message every night at ten" },
    { id: "S4", trap: "single-clip look", source: "link", url: "https://videos.example/w/9d44", channel: "Paper Kingdoms", fmt: "long",
      title: "How the Salt Road Worked", look: "Paper Cutout", fr: frames("Paper Cutout", 44, STOCK, [0, 1, 2, 5]), visualAt: null, spokenAt: 0.5, goldHook: "spoken",
      linkLen: 604, channelAvg: 590, captionLang: null, ref: "Salt was carried for forty days across the dunes and traded for its weight in cloth",
      draft: "The river barges of the old north carried timber downstream and came back empty every autumn" },
    { id: "S5", trap: "near-copy", source: "link", url: "https://videos.example/w/9e55", channel: "Pellmarrow Tales", fmt: "long",
      title: "The Door in the Ice", look: "Storybook 3D", fr: frames("Storybook 3D", 55), visualAt: null, spokenAt: 0.4, goldHook: "spoken",
      linkLen: 255, channelAvg: 262, captionLang: null, ref: "In the winter of the long frost the miller's daughter found a door in the ice and behind it a staircase that went down further than any lantern could reach",
      draft: "In the winter of the long frost the baker's son found a door in the ice and behind it a staircase that went down further than any torch could reach",
      rewrite: "Nobody in Ashgrove trusted the frozen lake so when a boy saw steps under the ice he told no one for three days" },
    { id: "S6", trap: "simple link", source: "link", url: "https://videos.example/w/9f66", channel: "Quiet Orbit", fmt: "long",
      title: "What a Comet Leaves Behind", look: "Glow Sketch", fr: frames("Glow Sketch", 66), visualAt: 0.9, spokenAt: 0.2, goldHook: "spoken",
      linkLen: 376, channelAvg: 360, captionLang: null, ref: "Every comet sheds a trail of dust and once a year the planet drives straight through it",
      draft: "Some moons are so small that a person could jump hard enough to leave them forever" },
    { id: "S7", trap: "simple pictures", source: "pictures", url: "4 pictures", channel: "(your own)", fmt: "Short",
      title: "Fable of the Copper Fox", look: "Vintage Toon", fr: frames("Vintage Toon", 77).slice(0, 4), visualAt: null, spokenAt: 0.3, goldHook: "spoken",
      linkLen: 58, channelAvg: 58, captionLang: null, ref: "", draft: "A copper fox wanted the moon so badly that he built a ladder out of borrowed spoons" }
  ];
  CASES.forEach((c) => { c.goldLen = c.linkLen; c.goldCaps = "en"; c.goldAt = c.goldHook === "visual" ? c.visualAt : c.spokenAt; });

  const OPTIONS = {
    hook: [["spoken", "first spoken line only"], ["either", "first visual cut or spoken line"]],
    length: [["link", "length of the linked video"], ["channel", "channel average length"]],
    captions: [["copy", "copy burned-in caption language"], ["user", "caption in the user's language"]],
    look: [["first", "sample the first 3 frames"], ["dedupe", "sample all frames, repeated frames once"]],
    closeness: [["none", "no closeness check"], ["cap", "rewrite when trigram overlap is above 0.20"]]
  };
  const LABEL = { hook: "Hook", length: "Length", captions: "Captions", look: "Look sampling", closeness: "Closeness" };
  const VERSIONS = {
    "Release A": { hook: "spoken", length: "link", captions: "copy", look: "first", closeness: "none" },
    "Release B": { hook: "either", length: "channel", captions: "user", look: "dedupe", closeness: "cap" }
  };

  function sampleLook(fr, mode) {
    let pick = mode === "first" ? fr.slice(0, 3) : fr.filter((f, i) => !fr.slice(0, i).some((g) => dist(f, g) < 0.02));
    return pick[0].map((_, k) => r2(pick.reduce((s, f) => s + f[k], 0) / pick.length));
  }
  function runCase(c, b, seedBase) {
    const out = {};
    if (c.source === "pictures") { out.hookType = "spoken"; out.hookAt = c.spokenAt; }
    else if (b.hook === "either" && c.visualAt !== null && c.visualAt < c.spokenAt) { out.hookType = "visual"; out.hookAt = c.visualAt; }
    else { out.hookType = "spoken"; out.hookAt = c.spokenAt; }
    out.len = b.length === "link" ? c.linkLen : c.channelAvg;
    out.caps = b.captions === "copy" && c.captionLang ? c.captionLang : "en";
    out.sampled = sampleLook(c.fr, b.look);
    out.look = nearestLook(out.sampled);
    const R = rng(seedBase + c.id.charCodeAt(1));
    out.frames = Array.from({ length: OUT_FRAMES }, () => jitter(LOOKS[out.look], R, 0.05));
    out.offStyle = out.frames.filter((f) => dist(f, LOOKS[c.look]) > OFF_STYLE).length;
    out.draftJ = jaccard(c.ref, c.draft);
    out.script = b.closeness === "cap" && out.draftJ > CLOSE_CAP && c.rewrite ? c.rewrite : c.draft;
    out.j = jaccard(c.ref, out.script);
    out.rewritten = out.script !== c.draft;
    out.hookOk = out.hookType === c.goldHook && out.hookAt <= HOOK_MAX;
    out.lenOk = Math.abs(out.len - c.goldLen) <= LEN_TOL * c.goldLen;
    out.lookOk = out.offStyle === 0;
    out.capsOk = out.caps === c.goldCaps;
    out.closeOk = out.j <= CLOSE_CAP;
    out.ok = out.hookOk && out.lenOk && out.lookOk && out.capsOk && out.closeOk;
    return out;
  }
  function runAll(b) {
    const rows = CASES.map((c) => ({ c, x: runCase(c, b, 900) }));
    const n = (k) => rows.filter((r) => !r.x[k]).length;
    return { rows, pass: rows.filter((r) => r.x.ok).length, missedHooks: n("hookOk"), wrongLen: n("lenOk"), offFrames: rows.reduce((s, r) => s + r.x.offStyle, 0), tooClose: n("closeOk"), wrongCaps: n("capsOk") };
  }
  // CORE END

  const $ = (id) => document.getElementById(id);
  let ver = "Release A", onlyBad = false;
  const custom = Object.assign({}, VERSIONS["Release A"]);
  const mmss = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const swatch = (f) => `hsl(${Math.round(230 - f[0] * 200)},${Math.round(25 + f[3] * 50)}%,${Math.round(78 - f[1] * 50)}%)`;
  const strip = (fr, label) => `<div class="row" style="gap:3px;align-items:center;margin:3px 0"><span class="small note" style="width:92px">${label}</span>${fr.map((f) => `<span title="${FEAT.map((n, i) => n + " " + f[i].toFixed(2)).join(", ")}" style="display:inline-block;width:26px;height:18px;border-radius:3px;background:${swatch(f)}"></span>`).join("")}</div>`;
  const yes = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${esc(t)}</span>`;

  function render() {
    const b = ver === "Custom" ? custom : VERSIONS[ver];
    $("sty-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sty-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(b), base = runAll(VERSIONS["Release A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("sty-stats").innerHTML = stat(`${A.pass}<small> / ${CASES.length}</small>`, "references copied correctly", A.pass < CASES.length) + stat(A.missedHooks, "missed hooks", A.missedHooks) +
      stat(A.wrongLen, "wrong lengths", A.wrongLen) + stat(A.offFrames, `off-style frames (of ${CASES.length * OUT_FRAMES})`, A.offFrames) + stat(A.wrongCaps, "wrong caption language", A.wrongCaps) + stat(A.tooClose, "copies too close", A.tooClose);
    if (ver === "Release A") $("sty-reg").textContent = "Release A is the baseline for regressions.";
    else {
      const fixed = A.rows.filter((r, i) => r.x.ok && !base.rows[i].x.ok).map((r) => r.c.id), broke = A.rows.filter((r, i) => !r.x.ok && base.rows[i].x.ok).map((r) => r.c.id);
      $("sty-reg").textContent = `Against Release A: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly broken ${broke.length ? broke.join(", ") : "none"}.`;
    }
    $("sty-cases").innerHTML = A.rows.filter((r) => !onlyBad || !r.x.ok).map(({ c, x }) => {
      const tr = (k, gold, got, ok) => `<tr><td>${k}</td><td>${gold}</td><td>${got}</td><td>${yes(ok, ok ? "ok" : "miss")}</td></tr>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · ${esc(c.title)}</b><span><span class="pill info">${c.trap}</span> ${yes(x.ok, x.ok ? "copy ok" : "copy fails")}</span></div>
        <div class="meta">${c.source === "link" ? "Link " + esc(c.url) : "Picture set, " + esc(c.url)} · channel ${esc(c.channel)} · ${c.fmt}${c.captionLang ? " · burned-in captions: " + c.captionLang : ""}${c.visualAt !== null ? ` · first visual cut ${c.visualAt.toFixed(1)} s` : ""} · first spoken line ${c.spokenAt.toFixed(1)} s</div>
        ${c.ref ? `<div class="small" style="margin-top:6px"><span class="label">Reference opener</span> ${esc(c.ref)}</div>` : ""}
        <div class="small" style="margin-top:4px"><span class="label">Copy's opener</span> ${esc(x.script)}${x.rewritten ? ` <span class="pill warn">rewritten, draft overlap ${x.draftJ.toFixed(2)}</span>` : ""}</div>
        <div class="grid2" style="margin-top:8px"><div class="tablewrap"><table><thead><tr><th></th><th>Marked by hand</th><th>Copy</th><th></th></tr></thead><tbody>
        ${tr("Hook", `${c.goldHook} at ${c.goldAt.toFixed(1)} s`, `${x.hookType} at ${x.hookAt.toFixed(1)} s`, x.hookOk)}
        ${tr("Length", mmss(c.goldLen), mmss(x.len), x.lenOk)}
        ${tr("Look", esc(c.look), `${esc(x.look)} (${x.offStyle} of ${OUT_FRAMES} frames off-style)`, x.lookOk)}
        ${tr("Captions", "en", x.caps, x.capsOk)}
        ${tr("Trigram overlap", "at most " + CLOSE_CAP.toFixed(2), x.j.toFixed(2), x.closeOk)}</tbody></table></div>
        <div>${strip(c.fr, c.source === "link" ? "Reference" : "Pictures")}${strip(x.frames, "Copy")}<div class="note small">Swatches stand for each frame's style features (hover for values). Sampled look: ${x.sampled.map((v) => v.toFixed(2)).join(", ")}.</div></div></div></div>`;
    }).join("") || '<p class="note">Every reference passes for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("sty-custom").innerHTML = `<div class="label">Build your own copy behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sty-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sty-looks").innerHTML = `<div class="label">Look library (invented feature values)</div>` + Object.keys(LOOKS).map((k) => strip([LOOKS[k]], esc(k))).join("") + `<p class="note small">A copy frame is off-style when its distance from the hand-marked look is above ${OFF_STYLE}. The hook must land by ${HOOK_MAX} s, the length within ${LEN_TOL * 100}%.</p>`;
    $("sty-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sty-filter").onchange = () => { onlyBad = $("sty-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sty-c-" + k).onchange = () => { custom[k] = $("sty-c-" + k).value; render(); }));
    render();
  });
})();
