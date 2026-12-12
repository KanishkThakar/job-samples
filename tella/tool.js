/* AI edit checks (demo). Four synthetic screen recordings reduced to word timings and on-screen actions (clicks,
   typing, dragging, scrolling), with filler words, long pauses and retakes. A rule set builds the expected cut list;
   two synthetic editor releases build theirs from the same timings; and a checker flags clipped words, cuts that
   land in an action, pauses removed mid-sentence, missed fillers and retakes, and removed content, for any cut list.
   Recordings and timings are generated with a seeded random generator. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Script syntax: word (a trailing "." ends a sentence), ~filler, |seconds (pause), |seconds:action:from:to (pause
  // with an action inside it), @click (a click while talking), { ... } (an abandoned take that is said again).
  const SCRIPTS = [
    { id: "R1", title: "Create a project", text: "Hi everyone. ~um In this video I will show you how to create a project. Open the dashboard and @click press new project. |2.6:typing:0.3:2.3 I just typed the name. Then |1.4 choose a template and @click press create. ~uh |1.6 That is all." },
    { id: "R2", title: "Share a recording", text: "Next let us share the video. { Click the export ~uh button on the } Click the share button at the top. @click |1.8:drag:0.2:1.5 Now drag the slider to make the link public. ~um So |1.2 copy the link and you are done." },
    { id: "R3", title: "Team settings", text: "Okay. ~so ~um the settings page has three tabs. ~uh General |1.1 billing and team. Click @click team. |3.0:scroll:0.5:2.6 Here you can invite people ~like by email." },
    { id: "R4", title: "New layout", text: "|2.2 Let me show you the new layout. ~uh The sidebar @click now folds away. |1.3 And the editor gets more room. { You can also ~um } You can also drag the panels. |2.0:drag:0.1:1.9" },
  ];
  function build(sc, seed) {
    const r = rng(seed); let t = 0.3, retake = false; const words = [], actions = [], pauses = [];
    sc.text.split(/\s+/).forEach((tok) => {
      if (tok === "{") { retake = true; return; } if (tok === "}") { retake = false; t += 0.45; return; }
      if (tok === "@click") { actions.push({ kind: "click", s: t - 0.1, e: t + 0.3 }); return; }
      if (tok[0] === "|") { const [d, kind, a, b] = tok.slice(1).split(":"); const p = { s: t, e: t + +d, act: null }; if (kind) { p.act = { kind, s: t + +a, e: t + +b }; actions.push(p.act); } pauses.push(p); t = p.e; return; }
      const filler = tok[0] === "~", w = tok.replace(/^~/, ""), end = /\.$/.test(w);
      const dur = filler ? 0.35 + 0.25 * r() : 0.12 + 0.055 * w.replace(".", "").length + 0.05 * r();
      words.push({ w: w.replace(".", ""), s: +t.toFixed(3), e: +(t + dur).toFixed(3), filler, retake, end });
      t += dur + (end ? 0.38 + 0.2 * r() : 0.04 + 0.08 * r());
    });
    return { ...sc, words, actions, pauses, len: +(t + 0.3).toFixed(2) };
  }
  const RECS = SCRIPTS.map((s, i) => build(s, 41 + i * 7));
  const merge = (cuts) => { const c = cuts.filter(([a, b]) => b - a > 0.01).map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]).sort((x, y) => x[0] - y[0]); const out = []; c.forEach((x) => { const l = out[out.length - 1]; if (l && x[0] <= l[1] + 1e-6) l[1] = Math.max(l[1], x[1]); else out.push(x.slice()); }); return out; };
  const PAD = 0.08;
  // Neighbours: the nearest word before / after an index that is not itself going to be removed.
  const keepWord = (w) => !w.filler && !w.retake;
  const prevKept = (rec, i) => { for (let k = i - 1; k >= 0; k--) if (keepWord(rec.words[k])) return rec.words[k]; return null; };
  const nextKept = (rec, i) => { for (let k = i + 1; k < rec.words.length; k++) if (keepWord(rec.words[k])) return rec.words[k]; return null; };
  // Shorten a pause to keep `keep` seconds, never touching an action inside it (plus a 0.2 s margin).
  const pauseCuts = (p, keep) => { const half = keep / 2; if (!p.act) return [[p.s + half, p.e - half]]; const out = []; if (p.act.s - 0.2 - (p.s + half) >= 0.3) out.push([p.s + half, p.act.s - 0.2]); if (p.e - half - (p.act.e + 0.2) >= 0.3) out.push([p.act.e + 0.2, p.e - half]); return out; };
  // Remove a filler or abandoned take with up to PAD of silence kept next to the neighbouring words, never into them.
  const wordCut = (rec, i) => { const w = rec.words[i], a = prevKept(rec, i), b = nextKept(rec, i); return [Math.min(w.s, a ? a.e + PAD : 0), Math.max(w.e, b ? b.s - PAD : rec.len)]; };
  const EDITORS = {
    "Expected cut list": (rec) => {
      const cuts = [];
      rec.words.forEach((w, i) => { if (!keepWord(w)) cuts.push(wordCut(rec, i)); });
      rec.pauses.forEach((p) => { if (p.e - p.s > 1.0) cuts.push(...pauseCuts(p, 0.5)); });
      // Never cut into an action: trim any cut that would.
      return merge(cuts.flatMap(([a, b]) => { let segs = [[a, b]]; rec.actions.forEach((x) => { segs = segs.flatMap(([s, e]) => (e <= x.s - 0.2 || s >= x.e + 0.2 ? [[s, e]] : [[s, x.s - 0.2], [x.e + 0.2, e]])); }); return segs; }));
    },
    "Editor v1 (synthetic)": (rec) => merge([
      ...rec.words.filter((w) => w.filler).map((w) => [w.s - 0.1, w.e + 0.1]),        // fixed padding around fillers
      ...rec.pauses.filter((p) => p.e - p.s > 1.0).map((p) => [p.s + 0.25, p.e - 0.25]), // ignores actions; no retake detection
    ]),
    "Editor v2 (synthetic)": (rec) => {
      const cuts = [];
      rec.words.forEach((w, i) => { if (!keepWord(w)) cuts.push(wordCut(rec, i)); });
      rec.pauses.forEach((p) => {
        const before = rec.words.filter((w) => w.e <= p.s + 0.01).pop(), after = rec.words.find((w) => w.s >= p.e - 0.01);
        const mid = before && after && !before.end && !p.act;
        if (mid && p.e - p.s > 0.7) cuts.push([before.e, after.s]);                    // removes the whole pause mid-sentence
        else if (p.e - p.s > 1.0) cuts.push(...pauseCuts(p, 0.5));
      });
      return merge(cuts);
    },
  };
  // The checker: works on any cut list, using only the timings.
  function check(rec, cuts) {
    const inCut = (s, e) => cuts.some(([a, b]) => a <= s + 0.01 && b >= e - 0.01);
    const overlap = (s, e) => cuts.reduce((m, [a, b]) => m + Math.max(0, Math.min(b, e) - Math.max(a, s)), 0);
    const flags = [];
    rec.words.forEach((w) => {
      const ov = overlap(w.s, w.e);
      if (ov > 0.02 && !inCut(w.s, w.e)) flags.push({ t: w.s, type: "clipped word", what: `“${w.w}” loses ${(ov * 1000).toFixed(0)} ms` });
      else if (inCut(w.s, w.e) && keepWord(w)) flags.push({ t: w.s, type: "content removed", what: `“${w.w}” is cut` });
      if (w.filler && !inCut(w.s, w.e)) flags.push({ t: w.s, type: "missed filler", what: `“${w.w}” kept` });
      if (w.retake && !inCut(w.s, w.e)) flags.push({ t: w.s, type: "missed retake", what: `“${w.w}” from the abandoned take kept` });
    });
    rec.actions.forEach((x) => { const ov = overlap(x.s, x.e); if (ov > 0.01) flags.push({ t: x.s, type: "cut in an action", what: `${x.kind} at ${x.s.toFixed(1)}s loses ${ov.toFixed(2)} s` }); });
    // Gaps between consecutive kept words after cutting.
    const kept = rec.words.filter((w) => !inCut(w.s, w.e));
    for (let i = 1; i < kept.length; i++) {
      const a = kept[i - 1], b = kept[i], gap = b.s - a.e - overlap(a.e, b.s);
      const hasAct = rec.actions.some((x) => x.s < b.s && x.e > a.e);
      if (!a.end && b.s - a.e >= 0.25 && gap < 0.1) flags.push({ t: a.e, type: "pause removed mid-sentence", what: `“${a.w} ${b.w}” joined with ${(gap * 1000).toFixed(0)} ms` });
      if (gap > 1.2 && !hasAct) flags.push({ t: a.e, type: "long pause left", what: `${gap.toFixed(1)} s of silence after “${a.w}”` });
    }
    const removed = cuts.reduce((s, [a, b]) => s + b - a, 0);
    return { flags, removed, final: rec.len - removed };
  }
  const iou = (A, B) => { const pts = [...new Set(A.concat(B).flat())].sort((a, b) => a - b); let i = 0, u = 0; const inside = (C, t) => C.some(([a, b]) => t >= a && t < b); for (let k = 1; k < pts.length; k++) { const m = (pts[k - 1] + pts[k]) / 2, d = pts[k] - pts[k - 1], x = inside(A, m), y = inside(B, m); if (x && y) i += d; if (x || y) u += d; } return u ? i / u : 1; };
  const TYPES = ["clipped word", "cut in an action", "pause removed mid-sentence", "missed filler", "missed retake", "content removed", "long pause left"];
  function timeline(rec, cutsA, cutsB, labelB, flags) {
    const W = 680, L = 70, R = 8, x = (t) => L + (t / rec.len) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} 150" width="100%" role="img" aria-label="Timeline of words, actions and cuts">`;
    const lab = (y, t) => `<text x="0" y="${y + 11}" font-size="11" fill="#5d6170">${t}</text>`;
    s += lab(8, "speech") + lab(40, "actions") + lab(64, "expected") + lab(88, esc(labelB).slice(0, 11)) + lab(112, "flags");
    rec.words.forEach((w) => { const c = w.filler ? "#c08a2c" : w.retake ? "#a15fb0" : "#8b93a7"; s += `<rect x="${x(w.s)}" y="8" width="${Math.max(1, x(w.e) - x(w.s))}" height="16" rx="2" fill="${c}"><title>${esc(w.w)} ${w.s.toFixed(2)}-${w.e.toFixed(2)}s</title></rect>`; if (x(w.e) - x(w.s) > w.w.length * 5.6) s += `<text x="${x(w.s) + 2}" y="20" font-size="9.5" fill="#fff">${esc(w.w)}</text>`; });
    rec.actions.forEach((a) => (s += `<rect x="${x(a.s)}" y="40" width="${x(a.e) - x(a.s)}" height="14" rx="2" fill="#2f5bea"><title>${a.kind}</title></rect>`));
    cutsA.forEach(([a, b]) => (s += `<rect x="${x(a)}" y="64" width="${Math.max(1, x(b) - x(a))}" height="14" fill="#17181c"/>`));
    cutsB.forEach(([a, b]) => (s += `<rect x="${x(a)}" y="88" width="${Math.max(1, x(b) - x(a))}" height="14" fill="#5d6170"/>`));
    flags.forEach((f) => (s += `<path d="M${x(f.t)},112 l5,10 l-10,0 z" fill="#b3261e"><title>${esc(f.type)}: ${esc(f.what)}</title></path>`));
    for (let t = 0; t <= rec.len; t += 5) s += `<text x="${x(t)}" y="146" font-size="10" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    return s + "</svg>";
  }
  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(EDITORS).slice(1);
    const gold = RECS.map((r) => EDITORS["Expected cut list"](r));
    const res = Object.fromEntries(names.map((n) => [n, RECS.map((r, i) => { const c = EDITORS[n](r); return { cuts: c, ...check(r, c), iou: iou(c, gold[i]) }; })]));
    const goldChk = RECS.map((r, i) => check(r, gold[i]));
    const count = (rows, ty) => rows.reduce((a, r) => a + r.flags.filter((f) => f.type === ty).length, 0);
    document.getElementById("tl-sum").innerHTML = `<table><tr><th>Check</th><th>Expected cut list</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${TYPES.map((ty) => `<tr><td>${ty}</td><td class="mono">${count(goldChk, ty)}</td>${names.map((n) => { const k = count(res[n], ty); return `<td class="mono"${k ? ' style="background:var(--bad-soft)"' : ""}>${k}</td>`; }).join("")}</tr>`).join("")}<tr><td>Overlap with the expected cuts (time)</td><td class="mono">100%</td>${names.map((n) => `<td class="mono">${(100 * res[n].reduce((a, r) => a + r.iou, 0) / RECS.length).toFixed(0)}%</td>`).join("")}</tr><tr><td>Total length after cuts (raw ${RECS.reduce((a, r) => a + r.len, 0).toFixed(1)} s)</td><td class="mono">${goldChk.reduce((a, r) => a + r.final, 0).toFixed(1)} s</td>${names.map((n) => `<td class="mono">${res[n].reduce((a, r) => a + r.final, 0).toFixed(1)} s</td>`).join("")}</tr></table>`;
    const selR = document.getElementById("tl-rec"), selE = document.getElementById("tl-ed"), ta = document.getElementById("tl-ta");
    selR.innerHTML = RECS.map((r, i) => `<option value="${i}">${r.id} · ${esc(r.title)} · ${r.len.toFixed(1)} s</option>`).join(""); selR.value = "0";
    selE.innerHTML = names.concat(["My cut list"]).map((n) => `<option>${esc(n)}</option>`).join(""); selE.value = names[0];
    const show = () => {
      const i = +selR.value, rec = RECS[i]; let cuts;
      if (selE.value === "My cut list") { try { cuts = merge(JSON.parse(ta.value)); } catch (e) { document.getElementById("tl-view").innerHTML = `<p class="err">Cut list must be JSON like [[1.2, 1.9], [4.0, 5.1]]: ${esc(e.message)}</p>`; return; } }
      else { cuts = res[selE.value][i].cuts; ta.value = JSON.stringify(cuts); }
      const c = check(rec, cuts);
      document.getElementById("tl-view").innerHTML = timeline(rec, gold[i], cuts, selE.value, c.flags)
        + `<div class="row small" style="gap:14px"><span><b style="color:#8b93a7">■</b> word</span><span><b style="color:#c08a2c">■</b> filler</span><span><b style="color:#a15fb0">■</b> abandoned take</span><span><b style="color:#2f5bea">■</b> action</span><span><b>■</b> cut</span><span style="color:#b3261e">▲ flag</span></div>`
        + `<div class="small mono" style="margin:8px 0">${esc(rec.text.replace(/\|(\d+(\.\d+)?)(:[a-z]+:[\d.]+:[\d.]+)?/g, (m, d, _, a) => `[pause ${d}s${a ? ", " + a.split(":")[1] : ""}]`))}</div>`
        + (c.flags.length ? c.flags.sort((a, b) => a.t - b.t).map((f) => `<div class="small"><span class="pill bad">${esc(f.type)}</span> ${f.t.toFixed(2)}s · ${esc(f.what)}</div>`).join("") : '<span class="pill good">no flags</span>')
        + `<div class="note" style="margin-top:6px">Expected cut list: ${esc(JSON.stringify(gold[i]))}</div>`;
    };
    selR.oninput = show; selE.oninput = show;
    document.getElementById("tl-go").onclick = () => { selE.value = "My cut list"; show(); };
    show();
  });
})();
