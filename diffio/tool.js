/* Restored speech word-accuracy test set (demo). Eight short invented clips, each with a known transcript, a damage
   type (machinery noise, room echo, clipping, two overlapping speakers, narrowband phone line, clean) and the words that must
   survive, marked by hand. No audio is played: each clip carries a synthetic transcript of the damaged original and a
   list of fragile spots, and each model release is modelled by which kinds of fragile spot it gets wrong. The tool
   transcribes before and after as text, aligns both against the reference word by word, and reports lost words,
   changed words, extra words and removed speakers by damage type. All clips, speakers and releases are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Each edit: w = reference word to start at, n = words replaced (default 1), to = replacement text ("" deletes).
  const CLIPS = [
    { id: "C1", name: "Pump room walkthrough", damage: "machinery noise",
      ref: [["A", "we open valve six then wait for the gauge to drop below forty before anyone goes in then we log the reading"]],
      must: ["six", "below", "forty", "log"],
      raw: [{ w: "valve", to: "value" }, { w: "gauge", to: "cage" }, { w: "forty", to: "thirty" }, { w: "reading", to: "" }],
      fx: [{ kind: "hiss", w: "six", to: "sick" }, { kind: "breath", w: "in", n: 2, to: "in" }] },
    { id: "C2", name: "Filter bay safety brief", damage: "machinery noise",
      ref: [["A", "the fifth filter sits behind the second panel so shut the feed first"]],
      must: ["fifth", "second", "shut", "first"],
      raw: [{ w: "filter", to: "filler" }, { w: "shut", to: "shot" }],
      fx: [{ kind: "hiss", w: "fifth", to: "fit" }, { kind: "hiss", w: "shut", to: "hut" }] },
    { id: "C3", name: "Hall announcement", damage: "room echo",
      ref: [["A", "please read the safety notes now and sign the sheet at the door"]],
      must: ["safety", "now", "sign"],
      raw: [{ w: "notes", to: "nodes" }, { w: "sheet", to: "seat" }],
      fx: [{ kind: "echo", w: "now", to: "now now" }, { kind: "echo", w: "sign", to: "sign sign" }] },
    { id: "C4", name: "Line stop shout", damage: "clipping",
      ref: [["A", "stop the belt stop it now the guard is open"]],
      must: ["stop", "stop", "guard", "open"],
      raw: [{ w: "belt", to: "bell" }, { w: "guard", to: "card" }],
      fx: [{ kind: "clip", w: "stop", to: "top" }, { kind: "clip", w: "open", to: "opal" }] },
    { id: "C5", name: "Delivery call, two voices", damage: "overlapping speakers",
      ref: [["A", "so the delivery moved to thursday morning"], ["B", "no it is friday now the driver called"], ["A", "right friday then"]],
      must: ["friday", "driver", "called"],
      raw: [{ w: "delivery", to: "delivered" }, { w: "called", to: "cold" }],
      fx: [{ kind: "speaker", spk: "B" }] },
    { id: "C6", name: "Callback over a phone line", damage: "narrowband phone line",
      ref: [["A", "call me back on line fifteen and ask for the sales desk before five"]],
      must: ["fifteen", "sales", "desk", "five"],
      raw: [{ w: "back", to: "bad" }, { w: "line", to: "wine" }],
      fx: [{ kind: "band", w: "fifteen", to: "fifty" }, { kind: "band", w: "desk", to: "deck" }, { kind: "band", w: "five", to: "fife" }] },
    { id: "C7", name: "Studio mic check", damage: "clean",
      ref: [["A", "this is just a short test of the studio microphone before we record"]],
      must: ["just", "short", "before"], raw: [], fx: [{ kind: "clean", w: "just", to: "" }] },
    { id: "C8", name: "Weekly show intro", damage: "clean",
      ref: [["A", "welcome back to the weekly show today we talk about bread"]],
      must: ["weekly", "today"], raw: [], fx: [] }
  ];
  const DAMAGE = ["machinery noise", "room echo", "clipping", "overlapping speakers", "narrowband phone line", "clean"];
  const KINDS = [
    ["hiss", "Soft consonants under hiss"], ["breath", "Breath between sentences"], ["echo", "Echo tails"],
    ["clip", "Clipped peaks"], ["speaker", "Second speaker"], ["band", "Narrowband phone audio"], ["clean", "Clean input"]
  ];
  const RELEASES = {
    "Release A": ["speaker", "clip", "band", "echo", "breath"],
    "Release B": ["hiss", "clean", "band"]
  };
  const custom = {}; KINDS.forEach(([k]) => (custom[k] = false));
  const failsFor = (v) => new Set(v === "Custom" ? KINDS.map(([k]) => k).filter((k) => custom[k]) : RELEASES[v]);

  const tokens = (c) => c.ref.flatMap(([spk, t]) => t.split(" ").map((w) => ({ w, spk })));
  function applyEdits(toks, edits) {
    const out = toks.map((t) => ({ ...t }));
    const at = edits.map((e) => {
      if (e.spk) return { e, idx: -1 };
      const idx = toks.findIndex((t) => t.w === e.w);
      if (idx < 0) throw new Error("edit word not found: " + e.w);
      return { e, idx };
    }).sort((a, b) => b.idx - a.idx);
    let res = out;
    at.forEach(({ e, idx }) => {
      if (e.spk) { res = res.filter((t) => t.spk !== e.spk); return; }
      const spk = res[idx].spk, rep = e.to ? e.to.split(" ").map((w) => ({ w, spk })) : [];
      res.splice(idx, e.n || 1, ...rep);
    });
    return res;
  }
  const before = (c) => applyEdits(tokens(c), c.raw);
  const restore = (c, fails) => applyEdits(tokens(c), c.fx.filter((f) => fails.has(f.kind)));

  // Word-level Levenshtein alignment with backtrace.
  function align(ref, hyp) {
    const n = ref.length, m = hyp.length, D = [];
    for (let i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(0)); D[i][0] = i; }
    for (let j = 0; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + (ref[i - 1].w === hyp[j - 1].w ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
    const ops = []; let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (ref[i - 1].w === hyp[j - 1].w ? 0 : 1)) {
        ops.push({ op: ref[i - 1].w === hyp[j - 1].w ? "ok" : "sub", r: ref[i - 1], h: hyp[j - 1] }); i--; j--;
      } else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push({ op: "del", r: ref[i - 1] }); i--; }
      else { ops.push({ op: "ins", h: hyp[j - 1] }); j--; }
    }
    ops.reverse();
    const cnt = (o) => ops.filter((x) => x.op === o).length;
    return { ops, sub: cnt("sub"), del: cnt("del"), ins: cnt("ins"), n, wer: n ? (cnt("sub") + cnt("del") + cnt("ins")) / n : 0 };
  }
  function score(c, fails) {
    const ref = tokens(c), b = align(ref, before(c)), hyp = restore(c, fails), a = align(ref, hyp);
    const left = {}; hyp.forEach((t) => (left[t.w] = (left[t.w] || 0) + 1));
    const mustLost = [];
    c.must.forEach((w) => { if (left[w]) left[w]--; else mustLost.push(w); });
    const spks = [...new Set(ref.map((t) => t.spk))];
    const removed = spks.filter((s) => {
      const total = ref.filter((t) => t.spk === s).length, kept = a.ops.filter((o) => o.op === "ok" && o.r.spk === s).length;
      return kept < total / 2;
    });
    return { c, b, a, hyp, mustLost, removed, changed: a.sub + a.del + a.ins > 0 };
  }
  const runAll = (fails) => CLIPS.map((c) => score(c, fails));
  const API = { CLIPS, RELEASES, tokens, before, restore, align, score, runAll, failsFor, custom };
  if (typeof module === "object" && module) module.exports = API;

  const pct = (x) => (100 * x).toFixed(1) + "%";
  const sum = (R, f) => R.reduce((s, r) => s + f(r), 0);
  function opsHtml(ops) {
    return ops.map((o) => o.op === "ok" ? esc(o.r.w) : o.op === "sub" ? `<span class="diff-del">${esc(o.r.w)}</span> <span class="diff-add">${esc(o.h.w)}</span>`
      : o.op === "del" ? `<span class="diff-del">${esc(o.r.w)}</span>` : `<span class="diff-add">${esc(o.h.w)}</span>`).join(" ");
  }
  const speakerText = (toks) => { const out = []; toks.forEach((t) => { const l = out[out.length - 1]; if (l && l.spk === t.spk) l.w.push(t.w); else out.push({ spk: t.spk, w: [t.w] }); }); return out.map((s) => `${s.spk}: ${s.w.join(" ")}`).join("\n") || "none"; };

  let ver = "Release A", sel = "C5";
  function render() {
    $("dfo-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("dfo-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(failsFor(ver)), A = runAll(failsFor("Release A"));
    const N = sum(R, (r) => r.a.n), mustN = sum(R, (r) => r.c.must.length);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const lost = sum(R, (r) => r.a.del), chg = sum(R, (r) => r.a.sub), ins = sum(R, (r) => r.a.ins), ml = sum(R, (r) => r.mustLost.length), sr = sum(R, (r) => r.removed.length);
    $("dfo-stats").innerHTML = st("Word error rate, before to after", pct(sum(R, (r) => r.b.sub + r.b.del + r.b.ins) / N) + " to " + pct((lost + chg + ins) / N), lost + chg + ins ? "warn" : "good", "over " + N + " reference words")
      + st("Lost / changed / extra words", `${lost} / ${chg} / ${ins}`, lost + chg + ins ? "bad" : "good", "after restoration")
      + st("Must-survive words lost", ml, ml ? "bad" : "good", "of " + mustN + " marked by hand; speakers removed: " + sr);
    const key = (r) => r.a.ops.filter((o) => o.op !== "ok").map((o) => r.c.id + "|" + o.op + "|" + (o.r ? o.r.w : "") + "|" + (o.h ? o.h.w : ""));
    const was = new Set(A.flatMap(key)), cur = new Set(R.flatMap(key));
    $("dfo-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${[...was].filter((k) => !cur.has(k)).length} word errors fixed, ${[...cur].filter((k) => !was.has(k)).length} new word errors.`;
    $("dfo-bytype").innerHTML = `<table style="min-width:640px"><thead><tr><th>Damage type</th><th>Clips</th><th>WER before</th><th>WER after</th><th>Lost</th><th>Changed</th><th>Extra</th><th>Must-survive lost</th><th>Speakers removed</th></tr></thead><tbody>${DAMAGE.map((d) => {
      const G = R.filter((r) => r.c.damage === d), n = sum(G, (r) => r.a.n);
      const bad = (x) => (x ? `<span class="pill bad">${x}</span>` : "0");
      return `<tr><td>${d}</td><td>${G.length}</td><td>${pct(sum(G, (r) => r.b.sub + r.b.del + r.b.ins) / n)}</td><td>${pct(sum(G, (r) => r.a.sub + r.a.del + r.a.ins) / n)}</td><td>${bad(sum(G, (r) => r.a.del))}</td><td>${bad(sum(G, (r) => r.a.sub))}</td><td>${bad(sum(G, (r) => r.a.ins))}</td><td>${bad(sum(G, (r) => r.mustLost.length))}</td><td>${bad(sum(G, (r) => r.removed.length))}</td></tr>`;
    }).join("")}</tbody></table>`;
    $("dfo-list").innerHTML = R.map((r) => `<button class="case ${r.changed ? "fail" : "pass"}" data-c="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.name)}</b><div class="meta">${esc(r.c.damage)}</div><span class="pill ${r.changed ? "bad" : "good"}">${r.changed ? (r.a.sub + r.a.del + r.a.ins) + " word errors" : "unchanged"}</span>${r.mustLost.length ? ` <span class="pill bad">${r.mustLost.length} must-survive lost</span>` : ""}${r.removed.length ? ` <span class="pill bad">speaker ${r.removed.join(", ")} removed</span>` : ""}</button>`).join("");
    const r = R.find((x) => x.c.id === sel);
    $("dfo-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.name)} (${esc(r.c.damage)})</div>
      <p class="small"><b>Reference transcript</b></p><pre class="mono small" style="white-space:pre-wrap">${esc(speakerText(tokens(r.c)))}</pre>
      <p class="small"><b>Transcript of the damaged original</b> (WER ${pct(r.b.wer)})</p><p class="mono small">${opsHtml(r.b.ops)}</p>
      <p class="small"><b>Transcript after restoration</b> (WER ${pct(r.a.wer)})</p><p class="mono small">${opsHtml(r.a.ops)}</p>
      <p class="small"><b>Words that must survive:</b> ${r.c.must.map((w) => esc(w)).join(", ")}. ${r.mustLost.length ? `<span class="pill bad">lost: ${esc(r.mustLost.join(", "))}</span>` : '<span class="pill good">all kept</span>'}</p>
      <p class="small"><b>Speakers in reference:</b> ${[...new Set(tokens(r.c).map((t) => t.spk))].join(", ")}. ${r.removed.length ? `<span class="pill bad">removed: ${r.removed.join(", ")}</span>` : '<span class="pill good">none removed</span>'}</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("dfo-custom").innerHTML = `<div class="label">Build your own release: tick the kinds of fragile spot it gets wrong</div><div class="grid3">${KINDS.map(([k, l]) => `<label class="small"><input type="checkbox" id="dfo-c-${k}"${custom[k] ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div>`;
    $("dfo-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dfo-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-c]"); if (b) { sel = b.getAttribute("data-c"); render(); } };
    KINDS.forEach(([k]) => ($("dfo-c-" + k).onchange = () => { custom[k] = $("dfo-c-" + k).checked; render(); }));
    render();
  });
})();
