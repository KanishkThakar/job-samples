/* Prompt edit checks (demo). Four short synthetic talking-head clips with word-level transcripts, one prompt each
   (remove pauses, add captions, tighten to 30 seconds, cut the ums), the expected cut points and caption timing
   computed from the words, and a checker that reads any release's edit list and captions and flags clipped words,
   dropped words, missed edits and caption drift. Scripts and timings are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r3 = (x) => Math.round(x * 1000) / 1000;
  // Sentences: text, optional (may be dropped to hit a length target). "um"/"uh" are fillers.
  const CLIPS = [
    { id: "K1", title: "Desk tour", prompt: "Remove the pauses", ops: ["pauses"], seed: 11, script: [
      ["Okay so this is the desk I edit on every day."], ["The monitor arm was the best twenty dollars I spent."], ["Cables run under this tray so nothing hangs down."], ["And that is the whole setup."]] },
    { id: "K2", title: "Three-ingredient pancakes", prompt: "Remove the pauses and add captions", ops: ["pauses", "captions"], seed: 23, script: [
      ["You need two bananas, two eggs and a cup of oats."], ["Blend them until it looks like thick batter."], ["Cook each one for two minutes a side on low heat."], ["Stack them while they are warm."], ["That is breakfast for two people."]] },
    { id: "K3", title: "Monthly product update", prompt: "Tighten to 30 seconds and add captions", ops: ["pauses", "fillers", "target", "captions"], target: 30, seed: 37, script: [
      ["Here is what changed in the app this month."], ["Um exports are now twice as fast on long projects."], ["Funny story, we found that bug while editing our own holiday video.", 1],
      ["You can also pick a caption style before you export."], ["We tried eleven styles and kept the four that people actually used.", 2], ["Templates now uh remember your last frame size."],
      ["That one came straight from a support ticket.", 3], ["Update today and tell us what breaks."]] },
    { id: "K4", title: "One-lamp lighting tip", prompt: "Cut the ums and uhs", ops: ["fillers"], seed: 41, script: [
      ["Um so today I want to show you how I light a room with one lamp."], ["Put the lamp uh just off to the side of your face."], ["Then um bounce it off a white wall."], ["That is it, uh, one lamp."]] },
  ];
  const FILL = new Set(["um", "uh"]);
  const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
  // Word timings: generated per clip from its seed, so every visitor sees the same clip.
  CLIPS.forEach((c) => {
    const r = rng(c.seed); let t = 0.5 + 0.4 * r(); c.words = [];
    c.script.forEach(([text, opt], si) => {
      text.split(/\s+/).forEach((tok, wi, arr) => {
        const f = FILL.has(norm(tok));
        if (f) t += 0.25 + 0.3 * r();
        const dur = f ? 0.28 + 0.2 * r() : 0.1 + 0.052 * norm(tok).length + 0.06 * r();
        c.words.push({ i: c.words.length, w: tok, s: r3(t), e: r3(t + dur), sent: si, filler: f, optional: opt || 0 });
        t += dur + (f ? 0.25 + 0.3 * r() : 0.02 + 0.09 * r());
        if (wi === arr.length - 1) t += r() < 0.45 ? 0.9 + 1.3 * r() : 0.2 + 0.35 * r();
      });
    });
    c.dur = r3(t + 0.3);
  });
  // ---- expected edit (the reference rules) ----
  const PAUSE = 0.5, PAD = 0.15, FPAD = 0.08;
  function invert(cuts, dur) { const k = []; let at = 0; cuts.slice().sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { if (a > at) k.push([at, a]); at = Math.max(at, b); }); if (at < dur) k.push([at, dur]); return k.map(([a, b]) => [r3(a), r3(b)]); }
  const outLen = (keep) => r3(keep.reduce((s, [a, b]) => s + b - a, 0));
  // bugs lets the same editor stand in for a faulty release.
  function edit(c, bugs) {
    bugs = bugs || {};
    const W = c.words, cuts = [];
    let alive = W.filter((w) => !(c.ops.includes("fillers") && w.filler && (!bugs.onlyUm || norm(w.w) === "um")));
    if (c.ops.includes("fillers")) W.filter((w) => w.filler && !alive.includes(w)).forEach((w) => {
      const p = W[w.i - 1], n = W[w.i + 1];
      cuts.push([p ? p.e + FPAD : 0, n ? n.s - FPAD : c.dur]);
    });
    const pauses = () => { const L = []; for (let i = 0; i <= alive.length; i++) {
      const a = i ? alive[i - 1].e : 0, b = i < alive.length ? alive[i].s : c.dur;
      if (b - a >= PAUSE) L.push([i ? a + PAD : 0, i < alive.length ? b - PAD + (bugs.overshoot && b - a >= 1 ? PAD + 0.07 : 0) : c.dur]);
    } return L; };
    let keep = invert(cuts.concat(c.ops.includes("pauses") ? pauses() : []), c.dur);
    if (c.target && bugs.hardTrim) { let left = c.target; keep = keep.reduce((k, [a, b]) => { if (left > 0) { const e = Math.min(b, a + left); k.push([a, r3(e)]); left -= e - a; } return k; }, []); }
    else if (c.target) {
      const opts = [...new Set(W.filter((w) => w.optional).map((w) => w.optional))].sort();
      for (const o of opts) {
        if (outLen(keep) <= c.target) break;
        const sent = alive.filter((w) => w.optional === o), before = alive.filter((w) => w.i < sent[0].i).pop(), after = alive.find((w) => w.i > sent[sent.length - 1].i);
        alive = alive.filter((w) => w.optional !== o);
        cuts.push([before ? before.e + PAD : 0, after ? after.s - PAD : c.dur]);
        keep = invert(cuts.concat(pauses()), c.dur);
      }
    }
    const res = { keep };
    if (c.ops.includes("captions")) res.captions = captions(c, keep, bugs.sourceTimeCaptions);
    return res;
  }
  const mapOut = (keep, t) => { let o = 0; for (const [a, b] of keep) { if (t >= b) o += b - a; else { if (t > a) o += t - a; break; } } return r3(o); };
  const keptFrac = (keep, w) => keep.reduce((s, [a, b]) => s + Math.max(0, Math.min(b, w.e) - Math.max(a, w.s)), 0) / (w.e - w.s);
  function captions(c, keep, sourceTime) {
    const words = c.words.filter((w) => !w.filler && keptFrac(keep, w) > 0.5), out = []; let cur = [];
    const flush = () => { if (!cur.length) return; const a = cur[0], b = cur[cur.length - 1];
      out.push({ text: cur.map((w) => w.w).join(" "), start: sourceTime ? a.s : mapOut(keep, a.s), end: sourceTime ? b.e : mapOut(keep, b.e) }); cur = []; };
    words.forEach((w, i) => { if (cur.length && (cur.map((x) => x.w).join(" ") + " " + w.w).length > 32) flush(); cur.push(w); if (!words[i + 1] || words[i + 1].sent !== w.sent) flush(); });
    return out;
  }
  const GOLD = Object.fromEntries(CLIPS.map((c) => [c.id, edit(c)]));
  const RELEASES = {
    "Editor v1 (synthetic)": Object.fromEntries(CLIPS.map((c) => [c.id, edit(c, { overshoot: true, sourceTimeCaptions: true, onlyUm: true })])),
    "Editor v2 (synthetic)": Object.fromEntries(CLIPS.map((c) => [c.id, edit(c, { onlyUm: true, hardTrim: true })])),
  };
  // ---- the checker: reads only the transcript labels, the expected cuts and the release output ----
  function check(c, out, tol) {
    const keep = (out && Array.isArray(out.keep) ? out.keep : []).map(([a, b]) => [+a, +b]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    const issues = [], W = c.words, add = (kind, msg, w) => issues.push({ kind, msg, w });
    const fr = W.map((w) => keptFrac(keep, w));
    W.forEach((w, i) => {
      const f = fr[i];
      if (f > 0.005 && f < 0.995) add("clipped", `“${w.w}” at ${w.s.toFixed(2)} s: ${Math.round((1 - f) * (w.e - w.s) * 1000)} ms of the word is cut`, w);
      else if (f <= 0.005 && !w.filler && !(c.target && w.optional)) add("dropped", `“${w.w}” at ${w.s.toFixed(2)} s is cut but nobody asked for it`, w);
      if (c.ops.includes("fillers") && w.filler && f >= 0.995) add("missed", `filler “${w.w}” at ${w.s.toFixed(2)} s is still in`, w);
    });
    // one line per run of dropped words
    issues.filter((x) => x.kind === "dropped").forEach((x, j, arr) => {
      if (j && arr[j - 1].w.i === x.w.i - 1) { x.hidden = true; return; }
      let k = j; while (arr[k + 1] && arr[k + 1].w.i === arr[k].w.i + 1) k++;
      if (k > j) x.msg = `${k - j + 1} words cut but nobody asked for it, from ${x.w.s.toFixed(2)} s: “${arr.slice(j, k + 1).map((y) => y.w.w).join(" ")}”`;
    });
    if (c.ops.includes("pauses")) { const kept = W.filter((w, i) => fr[i] > 0.5); for (let i = 1; i < kept.length; i++) { const g = mapOut(keep, kept[i].s) - mapOut(keep, kept[i - 1].e); if (g > PAUSE + 0.001) add("missed", `${g.toFixed(2)} s pause left before “${kept[i].w}”`, kept[i]); } }
    const len = outLen(keep);
    if (c.target && len > c.target + 0.001) add("missed", `output is ${len.toFixed(1)} s, target ${c.target} s`);
    const gold = GOLD[c.id], gc = invert(gold.keep, c.dur), rc = invert(keep, c.dur);
    const near = (x) => rc.some((y) => Math.abs(y[0] - x[0]) <= 0.1 && Math.abs(y[1] - x[1]) <= 0.1);
    const cutsOk = gc.filter(near).length;
    let caps = [];
    if (c.ops.includes("captions")) {
      const kw = W.filter((w, i) => !w.filler && fr[i] > 0.5); let p = 0;
      caps = (out.captions || []).map((cap) => {
        const toks = String(cap.text).split(/\s+/).map(norm).filter(Boolean), first = kw[p];
        let okText = true; for (const t of toks) { if (!kw[p] || norm(kw[p].w) !== t) { okText = false; break; } p++; }
        const last = kw[p - 1];
        if (!okText || !first) { add("drift", `caption “${cap.text}” does not match the kept words`); return { cap, bad: true }; }
        const ds = +cap.start - mapOut(keep, first.s), de = +cap.end - mapOut(keep, last.e), d = Math.max(Math.abs(ds), Math.abs(de));
        return { cap, ds, de, d, bad: d > tol };
      });
      const late = caps.filter((x) => x.d !== undefined && x.bad);
      late.forEach((x, j) => { if (!j) add("drift", `${late.length} of ${caps.length} captions are more than ${Math.round(tol * 1000)} ms off their words; the first is “${x.cap.text}” (start ${x.ds >= 0 ? "+" : ""}${Math.round(x.ds * 1000)} ms), the worst is ${Math.round(Math.max(...late.map((y) => y.d)) * 1000)} ms`); else issues.push({ kind: "drift", hidden: true }); });
      if (p < kw.length) add("missed", `${kw.length - p} kept words have no caption, from “${kw[p].w}”`);
    }
    return { keep, issues, len, cutsOk, cutsN: gc.length, caps };
  }
  // ---- picture of one clip: words on the source timeline, release cuts shaded, expected cuts as ticks ----
  function strip(c, res) {
    const W = 900, H = 70, L = 4, x = (t) => L + (t / c.dur) * (W - 2 * L);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Source timeline of ${esc(c.title)}"><rect x="${L}" y="18" width="${W - 2 * L}" height="34" fill="#f4f3ee"/>`;
    invert(res.keep, c.dur).forEach(([a, b]) => { s += `<rect x="${x(a)}" y="18" width="${Math.max(0.5, x(b) - x(a))}" height="34" fill="#fbe7e5"/>`; });
    invert(GOLD[c.id].keep, c.dur).forEach(([a, b]) => { s += `<line x1="${x(a)}" x2="${x(a)}" y1="8" y2="18" stroke="#2f5bea" stroke-width="1.5"/><line x1="${x(b)}" x2="${x(b)}" y1="8" y2="18" stroke="#2f5bea" stroke-width="1.5"/><line x1="${x(a)}" x2="${x(b)}" y1="10" y2="10" stroke="#2f5bea" stroke-width="1" stroke-dasharray="2 2"/>`; });
    const bad = new Set(res.issues.filter((i) => i.w && i.kind !== "missed").map((i) => i.w.i));
    c.words.forEach((w) => { s += `<rect x="${x(w.s)}" y="26" width="${Math.max(1, x(w.e) - x(w.s))}" height="18" rx="2" fill="${bad.has(w.i) ? "#b3261e" : w.filler ? "#c08a2c" : w.optional ? "#8b93a7" : "#17181c"}" opacity="${keptFrac(res.keep, w) > 0.5 ? 0.9 : 0.25}"><title>${esc(w.w)} ${w.s.toFixed(2)}-${w.e.toFixed(2)} s</title></rect>`; });
    for (let t = 0; t <= c.dur; t += 5) s += `<text x="${x(t)}" y="66" font-size="10" fill="#5d6170" text-anchor="middle">${t}s</text>`;
    return s + "</svg>";
  }
  function render(rel, tol) {
    const all = CLIPS.map((c) => ({ c, r: check(c, rel[c.id] || {}, tol) }));
    const n = (k) => all.reduce((s, x) => s + x.r.issues.filter((i) => i.kind === k).length, 0);
    const capN = all.reduce((s, x) => s + x.r.caps.length, 0), cutsOk = all.reduce((s, x) => s + x.r.cutsOk, 0), cutsN = all.reduce((s, x) => s + x.r.cutsN, 0);
    const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${v ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const pill = { clipped: "bad", dropped: "bad", drift: "warn", missed: "warn" }, word = { clipped: "clipped word", dropped: "dropped", drift: "caption drift", missed: "missed edit" };
    document.getElementById("cc-out").innerHTML = `<div class="grid3" style="margin-top:14px">${stat("Clipped words", n("clipped"), "Part of a word is cut off.")}${stat("Captions drifting", n("drift"), `More than ${Math.round(tol * 1000)} ms off their words, out of ${capN} captions.`)}${stat("Dropped or missed", n("dropped") + n("missed"), `${n("dropped")} words cut without being asked, ${n("missed")} edits not done.`)}</div>
      <p class="small" style="margin:10px 0 0">Expected cut points matched within 100 ms: <b>${cutsOk}/${cutsN}</b>. Blue ticks are the expected cuts, pink is what this release removed, red words are clipped or dropped, amber words are fillers, grey words are in sentences that may be dropped to hit a length target.</p>
      ${all.map(({ c, r }) => `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><div><b>${c.id} · ${esc(c.title)}</b> <span class="pill info">“${esc(c.prompt)}”</span></div><span class="small mono">${c.dur.toFixed(1)} s → ${r.len.toFixed(1)} s · cuts ${r.cutsOk}/${r.cutsN}</span></div>${strip(c, r)}
        ${r.issues.length ? r.issues.filter((i) => !i.hidden).map((i) => `<div class="small"><span class="pill ${pill[i.kind]}">${word[i.kind]}</span> ${esc(i.msg)}</div>`).join("") : '<span class="pill good">no problems found</span>'}
        ${r.caps.length ? `<details style="margin-top:8px"><summary class="small">Captions (${r.caps.length})</summary><div class="tablewrap" style="margin-top:6px"><table><tr><th>Caption</th><th>Start</th><th>End</th><th>Off by</th></tr>${r.caps.map((x) => `<tr><td>${esc(x.cap.text)}</td><td class="mono">${(+x.cap.start).toFixed(2)}</td><td class="mono">${(+x.cap.end).toFixed(2)}</td><td>${x.d === undefined ? '<span class="pill bad">text</span>' : `<span class="pill ${x.bad ? "bad" : "good"}">${Math.round(x.d * 1000)} ms</span>`}</td></tr>`).join("")}</table></div></details>` : ""}</div>`).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cc-clips").innerHTML = CLIPS.map((c) => `<div class="case"><div class="meta">${c.id} · ${c.dur.toFixed(1)} s · prompt “${esc(c.prompt)}”</div><div class="small">${c.words.map((w) => `<span title="${w.s.toFixed(2)}-${w.e.toFixed(2)} s" style="${w.filler ? "color:var(--warn)" : w.optional ? "color:var(--muted)" : ""}">${esc(w.w)}</span>`).join(" ")}</div><div class="meta" style="margin-top:6px">Expected: ${invert(GOLD[c.id].keep, c.dur).length} cuts, ${outLen(GOLD[c.id].keep).toFixed(1)} s out${GOLD[c.id].captions ? `, ${GOLD[c.id].captions.length} captions` : ""}</div></div>`).join("") +
      `<p class="small">Rules behind the expected edit: a gap of ${PAUSE} s or more between words is cut, leaving ${PAD} s of room on each side. A filler is cut with the gaps around it, leaving ${FPAD} s on each side. To hit a length target, pauses and fillers go first, then the sentences marked as optional, in order. Captions hold at most 32 characters, never cross a sentence, and run from the first word's start to the last word's end on the edited timeline.</p>`;
    const tabs = document.getElementById("cc-tabs"), ta = document.getElementById("cc-ta"), tolEl = document.getElementById("cc-tol"); const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const go = () => { document.getElementById("cc-tol-v").textContent = tolEl.value; let rel; try { rel = JSON.parse(ta.value); } catch (e) { document.getElementById("cc-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; } render(rel, +tolEl.value / 1000); };
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur]); draw(); go(); })); };
    ta.value = JSON.stringify(RELEASES[cur]); draw(); go();
    document.getElementById("cc-go").onclick = go; tolEl.oninput = go;
  });
})();
