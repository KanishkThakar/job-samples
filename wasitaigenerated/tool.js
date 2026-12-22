/* Mixed-authorship text detection test set (demo). Eight invented documents with a known writing history, labelled
   by passage with who wrote what, and hard cases planted on purpose: tool-corrected human text, a heavily edited
   machine draft, a second-language writer, machine-translated human text, a single generated paragraph inside a human
   page, and plain cases that should be easy. Each passage carries synthetic signal values (predictability, sentence
   variation, edit traces, second-language and translation markers) drawn from a seeded generator; each detector
   release turns them into a probability and a verdict. The tool reports false accusations, missed passages and
   calibration by category. No real detector or text generator is modelled or named. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Category: origin and mean signal values. pred: predictability (higher looks generated); vary: sentence variation
  // (lower looks generated); edit: share of words changed by a correction tool; l2: second-language markers; mt: translation markers.
  const CATS = {
    human: { label: "plain human", origin: "human", pred: 0.35, vary: 0.65, edit: 0.05, l2: 0.05, mt: 0.05 },
    gen: { label: "plain generated", origin: "generated", pred: 0.8, vary: 0.25, edit: 0.05, l2: 0.05, mt: 0.05 },
    toolfix: { label: "human, grammar fixed by a tool", origin: "human", pred: 0.62, vary: 0.55, edit: 0.7, l2: 0.05, mt: 0.05 },
    edited: { label: "generated draft, rewritten line by line", origin: "generated", pred: 0.58, vary: 0.45, edit: 0.35, l2: 0.05, mt: 0.05 },
    l2: { label: "human, second-language writer", origin: "human", pred: 0.7, vary: 0.35, edit: 0.05, l2: 0.8, mt: 0.05 },
    mt: { label: "human original, machine-translated", origin: "human", pred: 0.66, vary: 0.5, edit: 0.2, l2: 0.05, mt: 0.8 }
  };
  const DOCS = [
    { id: "D1", title: "Allotment society newsletter", kind: "plain human", p: [["human", "Our shed roof leaked again, so the seed swap moved to Tilda's porch."], ["human", "Bring labels. Last year three jars of 'beans' were radishes."]] },
    { id: "D2", title: "Product blurb for a desk lamp", kind: "plain generated", p: [["gen", "The Brindle desk lamp combines modern design with practical lighting for any workspace."], ["gen", "Its adjustable arm ensures optimal illumination for reading, working and relaxing."]] },
    { id: "D3", title: "Cover letter, corrected by a grammar tool", kind: "tool-corrected human", p: [["toolfix", "I have managed the night shift at a bakery for four years and I trained six new staff."], ["toolfix", "I am applying because your kitchen opens early and I am at my best before dawn."]] },
    { id: "D4", title: "Travel post rewritten from a generated draft", kind: "heavily edited generated", p: [["edited", "Corvel is a harbour town where the ferry is late and nobody minds."], ["edited", "Walk the sea wall at low tide and you will find the old salt sheds."]] },
    { id: "D5", title: "Lab report by a second-language writer", kind: "second-language writer", p: [["l2", "In this experiment we have measured the temperature of water during each two minutes."], ["l2", "The results are showing that the heating is more fast in the closed container."], ["l2", "We think the lid is the reason of this difference."]] },
    { id: "D6", title: "Club history, translated by machine", kind: "machine-translated human", p: [["mt", "The club was founded in a garage by four friends who wanted to repair bicycles."], ["mt", "In the first winter they repaired more bicycles than they could store."]] },
    { id: "D7", title: "Student essay with one generated paragraph", kind: "one generated paragraph", p: [["human", "My grandmother kept her recipes on the backs of electricity bills."], ["gen", "Family recipes serve as a vital link between generations, preserving cultural heritage and fostering a sense of identity."], ["human", "I still cannot read her handwriting for the plum cake."]] },
    { id: "D8", title: "Shop owner's blog with one generated paragraph", kind: "one generated paragraph", p: [["human", "We moved the shop two doors down because the old landlord sold the building."], ["human", "The new place has a window seat, which the cat took on the first day."], ["gen", "Relocating a small business presents unique challenges and exciting opportunities for growth."]] }
  ];
  const r = rng(20261222), jit = () => (r() - 0.5) * 0.03;
  DOCS.forEach((d) => (d.passages = d.p.map(([cat, text], i) => {
    const c = CATS[cat], f = {}; ["pred", "vary", "edit", "l2", "mt"].forEach((k) => (f[k] = +(c[k] + jit()).toFixed(3)));
    return { id: d.id + "." + (i + 1), cat, text, f, origin: c.origin };
  })));
  const KINDS = [...new Set(DOCS.map((d) => d.kind))];

  const OPTIONS = {
    unit: [["passage", "score each passage"], ["document", "one verdict for the whole document"]],
    l2: [["on", "adjust for second-language markers"], ["off", "no second-language adjustment"]],
    mt: [["on", "adjust for translation markers"], ["off", "no translation adjustment"]],
    edit: [["light", "light discount for correction-tool traces"], ["heavy", "heavy discount for correction-tool traces"], ["off", "no edit discount"]]
  };
  const LABEL = { unit: "Verdict unit", l2: "Second language", mt: "Translation", edit: "Edit traces" };
  const RELEASES = {
    "Release A": { unit: "document", l2: "off", mt: "off", edit: "off" },
    "Release B": { unit: "passage", l2: "on", mt: "off", edit: "heavy" }
  };
  const custom = { unit: "passage", l2: "on", mt: "on", edit: "light" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const K = 6, THRESH = 0.5, EDITW = { off: 0, light: 0.2, heavy: 0.5 };

  function passageProb(f, o) {
    let raw = (f.pred - 0.5) + (0.5 - f.vary);
    if (o.l2 === "on") raw -= 0.5 * f.l2;
    if (o.mt === "on") raw -= 0.3 * f.mt;
    raw -= EDITW[o.edit] * f.edit;
    return 1 / (1 + Math.exp(-K * raw));
  }
  function runAll(o) {
    return DOCS.map((d) => {
      const own = d.passages.map((p) => passageProb(p.f, o)), avg = own.reduce((s, x) => s + x, 0) / own.length;
      const ps = d.passages.map((p, i) => {
        const prob = o.unit === "document" ? avg : own[i], flag = prob >= THRESH;
        const res = p.origin === "human" ? (flag ? "false accusation" : "right") : (flag ? "right" : "missed");
        return { ...p, prob, flag, res };
      });
      return { d, ps, docProb: avg };
    });
  }
  // Expected calibration error over passages, 5 equal-width bins.
  function ece(ps) {
    let e = 0;
    for (let b = 0; b < 5; b++) {
      const B = ps.filter((p) => Math.min(4, Math.floor(p.prob * 5)) === b);
      if (!B.length) continue;
      const conf = B.reduce((s, p) => s + p.prob, 0) / B.length, acc = B.filter((p) => p.origin === "generated").length / B.length;
      e += (B.length / ps.length) * Math.abs(conf - acc);
    }
    return e;
  }
  const API = { CATS, DOCS, RELEASES, custom, optsFor, passageProb, runAll, ece };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "D7";
  const pct = (x) => Math.round(100 * x) + "%";
  function render() {
    $("wag-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("wag-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), P = R.flatMap((x) => x.ps), A = runAll(RELEASES["Release A"]).flatMap((x) => x.ps);
    const c = (G, k) => G.filter((p) => p.res === k).length, nH = P.filter((p) => p.origin === "human").length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("wag-stats").innerHTML = st("False accusations", c(P, "false accusation"), c(P, "false accusation") ? "bad" : "good", "of " + nH + " human-origin passages")
      + st("Missed generated passages", c(P, "missed"), c(P, "missed") ? "bad" : "good", "of " + (P.length - nH))
      + st("Calibration error", ece(P).toFixed(3), ece(P) > 0.15 ? "bad" : ece(P) > 0.08 ? "warn" : "good", "expected calibration error, 5 bins, 0 is perfect");
    const fixed = P.filter((p, i) => p.res === "right" && A[i].res !== "right").length, broke = P.filter((p, i) => p.res !== "right" && A[i].res === "right").length;
    $("wag-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} passages fixed, ${broke} newly wrong.`;
    $("wag-bycat").innerHTML = `<table style="min-width:600px"><thead><tr><th>Category</th><th>Passages</th><th>Generated share (truth)</th><th>Mean probability</th><th>False accusations</th><th>Missed</th></tr></thead><tbody>${Object.keys(CATS).map((k) => {
      const G = P.filter((p) => p.cat === k), b = (x) => (x ? `<span class="pill bad">${x}</span>` : "0");
      return `<tr><td>${CATS[k].label}</td><td>${G.length}</td><td>${pct(G.filter((p) => p.origin === "generated").length / G.length)}</td><td>${pct(G.reduce((s, p) => s + p.prob, 0) / G.length)}</td><td>${b(c(G, "false accusation"))}</td><td>${b(c(G, "missed"))}</td></tr>`;
    }).join("")}</tbody></table>`;
    $("wag-list").innerHTML = R.map((x) => { const bad = x.ps.filter((p) => p.res !== "right").length; return `<button class="case ${bad ? "fail" : "pass"}" data-d="${x.d.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.d.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.d.id} ${esc(x.d.title)}</b><div class="meta">${esc(x.d.kind)}</div><span class="pill ${bad ? "bad" : "good"}">${bad ? bad + " of " + x.ps.length + " passages wrong" : "all passages right"}</span></button>`; }).join("");
    const x = R.find((y) => y.d.id === sel);
    $("wag-detail").innerHTML = `<div class="label">${x.d.id} ${esc(x.d.title)}: document probability ${pct(x.docProb)}</div>${x.ps.map((p) => `<div class="case ${p.res === "right" ? "pass" : "fail"}" style="color:#15171d"><div class="meta">${p.id}: written by ${p.origin === "human" ? "a person" : "a text generator"} (${esc(CATS[p.cat].label)})</div><p class="small" style="margin:6px 0">${esc(p.text)}</p>
      <div style="background:#e7e5df;border-radius:4px;height:8px;overflow:hidden"><div style="width:${(100 * p.prob).toFixed(1)}%;height:8px;background:${p.flag ? "#b3412f" : "#3c7a55"}"></div></div>
      <div class="small mono">probability generated ${pct(p.prob)}; predictability ${p.f.pred}, variation ${p.f.vary}, edit ${p.f.edit}, second-language ${p.f.l2}, translation ${p.f.mt}</div>
      <span class="pill ${p.res === "right" ? "good" : "bad"}">${p.flag ? "flagged as generated" : "passed as human"}${p.res === "right" ? "" : ": " + p.res}</span></div>`).join("")}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("wag-custom").innerHTML = `<div class="label">Build your own detector release</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="wag-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("wag-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("wag-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-d]"); if (b) { sel = b.getAttribute("data-d"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("wag-c-" + k).onchange = () => { custom[k] = $("wag-c-" + k).value; render(); }));
    render();
  });
})();
