/* Handwriting capture quality test set (demo). Nine invented handwritten letter pages described as stroke and scan
   measurements plus reference text (no real images): a clean scan, blue ink on blue lined paper, a shadow across half
   the page, a slanted phone shot, light pencil, coloured paper, mixed print and cursive, a page where the personal name
   is swapped in, and a clean phone photo that should be easy. Each page is marked by hand with what the cleaned result
   must keep. Each capture release is a set of cleaning steps run through a simple measurement model; the script
   reports lost strokes, warping, background left in, text an OCR check cannot read, and names not in the writer's hand.
   All writers, letters and measurements are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r3 = (x) => Math.round(x * 1000) / 1000;

  // contrast: ink against paper, 0 to 1. shadow: fraction of page and depth. skew in degrees, keystone in percent.
  const BASE = { ink: "black", paper: "white", lined: false, lineHue: null, contrast: 0.8, shadowFrac: 0, shadowDepth: 0, skew: 0, keystone: 0, cursive: 0.2, nameSwap: false };
  const PAGES = [
    { id: "P1", what: "Clean flatbed scan, black pen on plain paper", text: "Thank you for the long walk on Sunday. I keep thinking about the river." },
    { id: "P2", what: "Blue ink on blue lined paper", ink: "blue", lined: true, lineHue: "blue", contrast: 0.55, text: "The garden is finally green again and the tomatoes are back." },
    { id: "P3", what: "Shadow across half the page", contrast: 0.6, shadowFrac: 0.5, shadowDepth: 0.6, text: "I found your old postcard in a book I had not opened in years." },
    { id: "P4", what: "Slanted phone shot from the side of the desk", contrast: 0.7, skew: 7, keystone: 4, text: "Write back when the move is done and tell me about the new street." },
    { id: "P5", what: "Light pencil letter", ink: "pencil", contrast: 0.2, text: "Sorry for the pencil, every pen in the house has run dry this week." },
    { id: "P6", what: "Yellow notepaper", paper: "yellow", contrast: 0.6, text: "Happy birthday to the best neighbour on the whole floor." },
    { id: "P7", what: "Mixed print and cursive", contrast: 0.7, cursive: 0.8, text: "PS: the recipe is on the back, in capitals so you can read it." },
    { id: "P8", what: "Circle letter with the reader's name swapped in", contrast: 0.7, nameSwap: true, name: "Selma", sample: "Dear friend, thank you all for reading, it means more than I can say.", text: "Dear Selma, this one is for you, written once and meant for each of you." },
    { id: "P9", what: "Clean phone photo, almost square to the page", contrast: 0.75, skew: 0.3, keystone: 0.2, text: "See you at the market on Saturday, I will bring the jam." },
  ].map((p) => Object.assign({}, BASE, p));
  // Hand marks: what the cleaned result must keep on every page. The thresholds are demo placeholders.
  const MUST = { kept: 0.95, bg: 0.05, warp: 0.5, cer: 0.05 };

  const OPTIONS = {
    threshold: [["global", "One global ink threshold"], ["adaptive", "Adaptive threshold per block"]],
    lines: [["none", "Leave ruled lines in"], ["hue", "Remove pixels with the ruled line's colour"], ["shape", "Remove long straight horizontal runs"]],
    paper: [["white", "Assume white paper"], ["estimate", "Estimate the paper colour and flatten it"]],
    deskew: [["rotate", "Rotate to level only"], ["perspective", "Correct rotation and perspective"]],
    ocr: [["print", "OCR check with a print model"], ["hand", "OCR check with a handwriting model"]],
    name: [["font", "Typeset the name in a script font"], ["glyphs", "Build the name from the writer's own letters"]],
  };
  const LABEL = { threshold: "Ink threshold", lines: "Ruled lines", paper: "Paper colour", deskew: "Deskew", ocr: "Readable text check", name: "Name swap" };
  const RELEASES = {
    "Release 1": { threshold: "global", lines: "none", paper: "white", deskew: "rotate", ocr: "print", name: "font" },
    "Release 2": { threshold: "adaptive", lines: "hue", paper: "estimate", deskew: "perspective", ocr: "hand", name: "font" },
  };
  const custom = { threshold: "adaptive", lines: "shape", paper: "estimate", deskew: "perspective", ocr: "hand", name: "glyphs" };
  const PROB = { lost: "lost strokes", bg: "background left in", warp: "warping", ocr: "text not readable", name: "name not in the writer's hand" };

  function clean(p, c) {
    const T = c.threshold === "global" ? 0.3 : 0.12, shaded = c.threshold === "global" ? p.contrast * (1 - p.shadowDepth) : p.contrast * (1 - 0.2 * p.shadowDepth);
    let kept = (1 - p.shadowFrac) * (p.contrast >= T ? 1 : 0) + p.shadowFrac * (shaded >= T ? 1 : 0), bg = 0;
    if (c.threshold === "global" && p.shadowDepth >= 0.4) bg += p.shadowFrac;
    if (p.lined && c.lines === "none") bg += 0.08;
    if (p.lined && c.lines === "hue" && p.ink === p.lineHue) kept *= 0.6;
    if (p.paper !== "white" && c.paper === "white") bg += 0.3;
    const skew = c.deskew === "rotate" || c.deskew === "perspective" ? 0 : p.skew, key = c.deskew === "perspective" ? 0 : p.keystone;
    const cer = r3((1 - kept) * 0.8 + bg * 0.3 + (skew + key) * 0.01 + (c.ocr === "print" ? p.cursive * 0.08 : 0));
    let nameOk = true;
    if (p.nameSwap) { const have = new Set(p.sample.toLowerCase()); nameOk = c.name === "glyphs" && [...p.name.toLowerCase()].every((ch) => have.has(ch)); }
    return { kept: r3(kept), bg: r3(bg), skew, key, cer, nameOk };
  }
  function check(p, o) {
    const probs = [];
    if (o.kept < MUST.kept) probs.push("lost");
    if (o.bg > MUST.bg) probs.push("bg");
    if (o.skew > MUST.warp || o.key > MUST.warp) probs.push("warp");
    if (o.cer > MUST.cer) probs.push("ocr");
    if (!o.nameOk) probs.push("name");
    return probs;
  }
  function run(c) {
    const res = PAGES.map((p) => { const o = clean(p, c), probs = check(p, o); return { p, o, probs, ok: !probs.length }; }), n = (k) => res.filter((r) => r.probs.includes(k)).length;
    return { res, pass: res.filter((r) => r.ok).length, lost: n("lost"), warp: n("warp"), bg: n("bg") };
  }
  // What the OCR check reads back: each character is lost with probability equal to the modelled error rate.
  function readBack(p, cer, i) { const R = rng(9100 + i); return [...p.text].map((ch) => (ch !== " " && R() < cer ? "·" : ch)).join(""); }

  let ver = "Release 1", onlyBad = false;
  function render() {
    const c = ver === "Custom" ? custom : RELEASES[ver];
    $("wmh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("wmh-custom").style.display = ver === "Custom" ? "" : "none";
    const A = run(c), base = run(RELEASES["Release 1"]);
    $("wmh-stats").innerHTML = [["Pages that pass", `${A.pass}<small> / ${PAGES.length}</small>`], ["Lost strokes", String(A.lost)], ["Warped pages", String(A.warp)], ["Background left in", String(A.bg)]]
      .map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const fresh = A.res.map((r, i) => ({ id: r.p.id, n: r.probs.filter((k) => !base.res[i].probs.includes(k)) })).filter((x) => x.n.length);
    $("wmh-reg").textContent = ver === "Release 1" ? "Release 1 is the baseline for new problems." : fresh.length ? "New problems that Release 1 did not have: " + fresh.map((x) => x.id + " " + x.n.map((k) => PROB[k]).join(", ")).join("; ") + "." : "No page has a problem that Release 1 did not have.";
    $("wmh-list").innerHTML = A.res.map((r, i) => [r, i]).filter(([r]) => !onlyBad || !r.ok).map(([r, i]) => {
      const p = r.p, o = r.o, pills = r.ok ? '<span class="pill good">keeps everything marked</span>' : r.probs.map((k) => `<span class="pill bad">${PROB[k]}</span>`).join(" ");
      const meas = [["Ink", p.ink], ["Paper", p.paper + (p.lined ? ", " + p.lineHue + " lines" : "")], ["Stroke contrast", p.contrast], ["Shadow", p.shadowFrac ? `${p.shadowFrac * 100}% of page, depth ${p.shadowDepth}` : "none"], ["Skew / keystone", `${p.skew}° / ${p.keystone}%`], ["Cursive share", p.cursive]];
      const outs = [["Strokes kept", o.kept, o.kept >= MUST.kept, "≥ " + MUST.kept], ["Background left", o.bg, o.bg <= MUST.bg, "≤ " + MUST.bg], ["Residual skew / keystone", `${o.skew}° / ${o.key}%`, o.skew <= MUST.warp && o.key <= MUST.warp, "≤ " + MUST.warp], ["OCR character error", o.cer, o.cer <= MUST.cer, "≤ " + MUST.cer]];
      if (p.nameSwap) outs.push(["Name ‘" + p.name + "’", o.nameOk ? "writer's own letters" : "script font", o.nameOk, "writer's hand"]);
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${p.id} · ${esc(p.what)}</b><span>${pills}</span></div>
        <div class="wmh-grid" style="margin-top:8px"><div style="min-width:0"><div class="label">Capture measurements</div><div class="wmh-wrap"><table class="wmh-t">${meas.map(([k, v]) => `<tr><td>${k}</td><td class="mono">${esc(v)}</td></tr>`).join("")}</table></div></div>
        <div style="min-width:0"><div class="label">After ${esc(ver)}</div><div class="wmh-wrap"><table class="wmh-t"><tr><th>Measure</th><th>Result</th><th>Must be</th></tr>${outs.map(([k, v, ok, m]) => `<tr><td>${esc(k)}</td><td class="mono" style="color:var(--${ok ? "good" : "bad"})">${esc(v)}</td><td class="mono">${esc(m)}</td></tr>`).join("")}</table></div></div></div>
        <div class="small" style="margin-top:8px"><span class="label">Reference text</span> ${esc(p.text)}<br><span class="label">OCR check reads</span> <span class="mono">${esc(readBack(p, o.cer, i))}</span></div></div>`;
    }).join("") || '<p class="note">Every page keeps what is marked for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("wmh-custom").innerHTML = `<div class="label">Build your own capture steps</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="wmh-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("wmh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("wmh-filter").onchange = () => { onlyBad = $("wmh-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("wmh-c-" + k).onchange = () => { custom[k] = $("wmh-c-" + k).value; render(); }));
    render();
  });
})();
