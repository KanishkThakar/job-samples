/* Meeting transcript test set (demo). Nine short synthetic meetings (three per platform) with overlapping speech,
   accented English and Hindi-English code-switching, a reference transcript with speaker labels for each, and a
   scorer that aligns any release's transcript word by word (Levenshtein) to report word error rate and speaker
   attribution per platform, per condition and per release. Meetings, speakers and lines are invented; no audio is
   involved. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const U = (spk, text) => ({ spk, text });
  const MEETINGS = [
    { id: "Z1", platform: "Zoom", tags: ["overlap"], ref: [U("Asha", "okay so the launch moves to the second week of march"), U("Daniel", "wait does that include the android build"), U("Asha", "yes android and ios together"), U("Daniel", "then we need the store review done by friday")] },
    { id: "Z2", platform: "Zoom", tags: ["code-switch"], ref: [U("Rohan", "invoice kal tak bhej dena otherwise finance will hold the payment"), U("Meera", "haan main aaj shaam tak bhej deti hoon"), U("Rohan", "and please cc the vendor team")] },
    { id: "Z3", platform: "Zoom", tags: ["accent"], ref: [U("Kwame", "the sensor batch from the third lot failed calibration"), U("Priya", "how many units failed"), U("Kwame", "forty two out of three hundred")] },
    { id: "G1", platform: "Google Meet", tags: ["overlap", "code-switch"], ref: [U("Priya", "client ne bola that the demo should be on thursday"), U("Arjun", "thursday is fine but not before eleven"), U("Priya", "theek hai eleven thirty then"), U("Arjun", "eleven thirty works")] },
    { id: "G2", platform: "Google Meet", tags: ["accent"], ref: [U("Siobhan", "we should move the data to the new bucket before the audit"), U("Tomas", "the audit starts on the fourteenth"), U("Siobhan", "then we have nine working days")] },
    { id: "G3", platform: "Google Meet", tags: ["clean"], ref: [U("Neha", "lets review the open tickets from last sprint"), U("Daniel", "there are six open and two are blocked"), U("Neha", "who owns the blocked ones")] },
    { id: "T1", platform: "Teams", tags: ["overlap"], ref: [U("Farah", "budget approval came through this morning"), U("Vikram", "great so we can sign the contract"), U("Farah", "not yet legal still has comments"), U("Vikram", "oh okay")] },
    { id: "T2", platform: "Teams", tags: ["code-switch", "accent"], ref: [U("Vikram", "yeh numbers galat lag rahe hain can you recheck the march sheet"), U("Kwame", "i will recheck it and send it by noon"), U("Vikram", "accha thanks")] },
    { id: "T3", platform: "Teams", tags: ["clean"], ref: [U("Meera", "the new pricing page goes live on monday"), U("Arjun", "did marketing approve the copy"), U("Meera", "yes they signed off yesterday")] },
  ];
  // A release is the reference with edits: text substitutions, speaker relabels, and overlap merges
  // (utterance u is appended to the previous utterance and takes its speaker).
  function apply(ref, ops) {
    let segs = ref.map((u) => ({ ...u }));
    ops.filter((o) => o.sub).forEach((o) => (segs[o.u].text = segs[o.u].text.replace(o.sub[0], o.sub[1])));
    ops.filter((o) => o.spk).forEach((o) => (segs[o.u].spk = o.spk));
    ops.filter((o) => o.merge !== undefined).sort((a, b) => b.merge - a.merge).forEach((o) => { segs[o.merge - 1].text += " " + segs[o.merge].text; segs.splice(o.merge, 1); });
    return segs;
  }
  const EDITS = {
    "Transcriber v1 (synthetic)": {
      Z1: [{ merge: 2 }], Z2: [{ u: 0, sub: ["kal tak bhej dena", "call tuck badge dena"] }, { u: 1, sub: ["haan main aaj shaam tak bhej deti hoon", "han mein aaj sham tak bhej the tea hoon"] }],
      Z3: [{ u: 0, sub: ["sensor batch from the third", "sense of batch from the tired"] }, { u: 2, sub: ["three hundred", "tree hundred"] }],
      G1: [{ u: 0, sub: ["client ne bola", "client named bola"] }, { merge: 3 }], G2: [{ u: 0, sub: ["bucket", "bracket"] }, { u: 1, sub: ["fourteenth", "fortieth"] }],
      T1: [{ merge: 3 }], T2: [{ u: 0, sub: ["yeh numbers galat lag rahe", "yeah numbers got a lack rahe"] }, { u: 2, sub: ["accha", "a chat"] }],
    },
    "Transcriber v2 (synthetic)": {
      Z2: [{ u: 1, sub: ["hoon", "hun"] }], Z3: [{ u: 0, sub: ["third lot", "third lord"] }],
      G1: [{ merge: 3 }], G2: [{ u: 1, sub: ["fourteenth", "fortieth"] }], G3: [{ u: 1, spk: "Neha" }],
      T2: [{ u: 0, sub: ["galat", "galath"] }],
    },
  };
  const RELEASES = Object.fromEntries(Object.entries(EDITS).map(([n, e]) => [n, Object.fromEntries(MEETINGS.map((m) => [m.id, apply(m.ref, e[m.id] || [])]))]));
  const words = (segs) => segs.flatMap((s) => String(s.text).toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => ({ w, spk: String(s.spk).trim().toLowerCase() })));
  // Word-level Levenshtein alignment with a backtrace.
  function align(R, H) {
    const n = R.length, m = H.length, d = Array.from({ length: n + 1 }, (_, i) => [i, ...Array(m).fill(0)]);
    for (let j = 1; j <= m; j++) d[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (R[i - 1].w === H[j - 1].w ? 0 : 1));
    const ops = []; let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (R[i - 1].w === H[j - 1].w ? 0 : 1)) { ops.push({ op: R[i - 1].w === H[j - 1].w ? "ok" : "sub", r: R[i - 1], h: H[j - 1] }); i--; j--; }
      else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.push({ op: "del", r: R[i - 1] }); i--; }
      else { ops.push({ op: "ins", h: H[j - 1] }); j--; }
    }
    return ops.reverse();
  }
  function scoreMeeting(m, hyp) {
    const ops = align(words(m.ref), words(hyp));
    const c = (o) => ops.filter((x) => x.op === o).length, N = ops.filter((x) => x.r).length;
    const paired = ops.filter((x) => x.r && x.h), spkOk = paired.filter((x) => x.r.spk === x.h.spk).length;
    return { ops, N, S: c("sub"), D: c("del"), I: c("ins"), paired: paired.length, spkOk };
  }
  const agg = (rows) => { const t = rows.reduce((a, r) => ({ N: a.N + r.N, E: a.E + r.S + r.D + r.I, P: a.P + r.paired, K: a.K + r.spkOk }), { N: 0, E: 0, P: 0, K: 0 }); return { wer: t.E / t.N, spk: t.K / t.P, n: rows.length }; };
  const pc = (x) => (100 * x).toFixed(1) + "%";
  function scoreRelease(rel) { return MEETINGS.map((m) => ({ m, ...scoreMeeting(m, rel[m.id] || []) })); }
  function table(title, groups, all) {
    const names = Object.keys(all);
    return `<div class="label" style="margin-top:14px">${title}</div><div class="tablewrap"><table><tr><th></th>${names.map((n) => `<th colspan="2">${esc(n)}</th>`).join("")}</tr><tr><th></th>${names.map(() => "<th>WER</th><th>Speaker right</th>").join("")}</tr>${groups.map(([label, pick]) => `<tr><td>${esc(label)}</td>${names.map((n) => { const a = agg(all[n].filter((r) => pick(r.m))); return `<td class="mono">${pc(a.wer)}</td><td class="mono"${a.spk < 1 ? ' style="color:var(--bad)"' : ""}>${pc(a.spk)}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
  }
  function diff(r) {
    return r.ops.map((x) => {
      const spkBad = x.r && x.h && x.r.spk !== x.h.spk;
      const st = spkBad ? ' style="text-decoration:underline wavy var(--warn)"' : "";
      if (x.op === "ok") return `<span${st}>${esc(x.r.w)}</span>`;
      if (x.op === "sub") return `<span class="diff-del">${esc(x.r.w)}</span><span class="diff-add"${st}>${esc(x.h.w)}</span>`;
      if (x.op === "del") return `<span class="diff-del">${esc(x.r.w)}</span>`;
      return `<span class="diff-add">+${esc(x.h.w)}</span>`;
    }).join(" ");
  }
  const toLines = (segs) => segs.map((s) => `${s.spk}: ${s.text}`).join("\n");
  const fromLines = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const k = l.indexOf(":"); return k > 0 ? { spk: l.slice(0, k).trim(), text: l.slice(k + 1) } : { spk: "?", text: l }; });
  window.addEventListener("DOMContentLoaded", () => {
    const all = Object.fromEntries(Object.entries(RELEASES).map(([n, r]) => [n, scoreRelease(r)]));
    const names = Object.keys(all);
    document.getElementById("ra-sum").innerHTML = names.map((n) => { const a = agg(all[n]); const bad = all[n].filter((r) => r.S + r.D + r.I > 0 || r.spkOk < r.paired).length; return `<div class="card"><div class="label">${esc(n)}</div><div class="stat">${pc(a.wer)} <small>WER over all ${MEETINGS.length} meetings</small></div><div class="note">Speaker right on ${pc(a.spk)} of aligned words. ${MEETINGS.length - bad} of ${MEETINGS.length} meetings perfect.</div></div>`; }).join("");
    const plats = [...new Set(MEETINGS.map((m) => m.platform))], tags = [...new Set(MEETINGS.flatMap((m) => m.tags))];
    document.getElementById("ra-tables").innerHTML = table("By platform", plats.map((p) => [p, (m) => m.platform === p]), all) + table("By condition (a meeting can have two)", tags.map((t) => [t, (m) => m.tags.includes(t)]), all)
      + table("By meeting", MEETINGS.map((m) => [`${m.id} · ${m.platform} · ${m.tags.join(", ")}`, (x) => x === m]), all);
    const selM = document.getElementById("ra-meet"), selR = document.getElementById("ra-rel"), ta = document.getElementById("ra-ta"), out = document.getElementById("ra-diff");
    selM.innerHTML = MEETINGS.map((m, i) => `<option value="${i}">${m.id} · ${m.platform} · ${m.tags.join(", ")}</option>`).join(""); selM.value = "0";
    selR.innerHTML = names.concat(["My own transcript"]).map((n) => `<option>${esc(n)}</option>`).join(""); selR.value = names[0];
    const show = () => {
      const m = MEETINGS[+selM.value]; let hyp;
      if (selR.value === "My own transcript") hyp = fromLines(ta.value); else { hyp = RELEASES[selR.value][m.id]; ta.value = toLines(hyp); }
      const r = scoreMeeting(m, hyp);
      out.innerHTML = `<div class="row" style="gap:16px;margin:8px 0"><span class="pill ${r.S + r.D + r.I ? "bad" : "good"}">WER ${pc((r.S + r.D + r.I) / r.N)}</span><span class="note">${r.S} substituted, ${r.D} deleted, ${r.I} inserted, of ${r.N} reference words</span><span class="pill ${r.spkOk < r.paired ? "warn" : "good"}">speaker right ${r.spkOk}/${r.paired}</span></div>
        <div class="card small" style="line-height:2">${diff(r)}</div><div class="label" style="margin-top:12px">Reference</div><div class="small mono" style="white-space:pre-wrap">${esc(toLines(m.ref))}</div>`;
    };
    selM.oninput = show; selR.oninput = show;
    document.getElementById("ra-go").onclick = () => { selR.value = "My own transcript"; show(); };
    show();
  });
})();
