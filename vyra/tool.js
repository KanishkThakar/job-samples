/* AI video edit evaluation set (demo). Twelve synthetic edit requests, each a creator's clips described in words, a
   transcript with word timings, a track with a beat grid and hand-marked rules for what a good edit must keep. Two
   editing versions return an edit (cuts, captions, music levels, take, crop) for every case, and an independent scorer
   checks each edit: clean cuts, caption accuracy (WER, brand and slang terms, timing), music under speech, best take,
   vertical crop and notes followed. Creators, clips, tracks and transcripts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r3 = (x) => Math.round(x * 1000) / 1000;

  // Hand-marked rules shared by every case (thresholds chosen for this sample).
  const RULE = { pad: 0.03, beatTol: 0.05, margin: 10, gapMin: -6, maxWer: 0.1, maxOffset: 0.12 };
  const NORMAL = { rate: 1, gap: [0.06, 0.14], pause: [0.45, 0.7] };
  const C = (o) => Object.assign({ speech: NORMAL, voice: -16, every: 4, terms: [], asr: {}, lag: {} }, o);
  const CASES = [
    C({ id: "C01", tag: "easy clip", creator: "Fernloop Kitchen", seed: 8, request: "edit all my pasta clips from tonight, cut to the beat, captions and music",
      clips: ["wide shot, pot coming to the boil", "close-up, zesting a lemon", "talking to camera at the counter"],
      text: "Tonight we are making a quick lemon pasta. Boil the water first and salt it well. Zest one lemon while the pasta cooks. Toss it with butter and that is dinner.",
      track: { name: "Zelvo Run", bpm: 120, first: 0.2, lufs: -14 } }),
    C({ id: "C02", tag: "cuts near words", creator: "Tidewhisk Coffee", seed: 22, request: "edit my latte art clips to this track",
      clips: ["talking to camera, fast, few pauses", "overhead, steaming milk", "close-up, the pour"],
      speech: { rate: 0.8, gap: [0.015, 0.06], pause: [0.35, 0.5] },
      text: "Okay so the trick to latte art is the milk not the pour. Steam it until it looks like wet paint. Tap the jug and swirl it. Then pour low and fast and pull through.",
      track: { name: "Brimquay", bpm: 128, first: 0.15, lufs: -14 } }),
    C({ id: "C03", tag: "brand name in captions", creator: "Mudlark Pots", seed: 33, request: "edit my glaze test clips with captions",
      clips: ["mug on the wheel", "dipping the mug in glaze", "kiln opening, finished mug"], terms: ["Zorvane"],
      asr: { v1: { Zorvane: ["sour", "vein"] } },
      text: "This is my new Zorvane glaze on a stoneware mug. It goes on pale blue and comes out of the kiln a deep teal. Three coats, then a clear rim. Zorvane might be my favourite now.",
      track: { name: "Oxtide Loop", bpm: 96, first: 0.3, lufs: -15 } }),
    C({ id: "C04", tag: "slang in captions", creator: "Velvetcrate Fits", seed: 44, request: "make a fit check from these, captions word for word",
      clips: ["mirror, full outfit", "close-up, jacket label", "spin in the hallway"], terms: ["lowkey", "ate", "no cap"],
      asr: { v1: { lowkey: ["low", "key"], ate: ["eight"], cap: ["cab"] }, v2: { ate: ["eight"] } },
      text: "Okay this fit lowkey ate. The jacket is thrifted, no cap, four dollars. Wide trousers, white sneakers and a little silver chain to finish it.",
      track: { name: "Fennimar Heat", bpm: 110, first: 0.25, lufs: -14 } }),
    C({ id: "C05", tag: "loud music under speech", creator: "Gymsprout", seed: 55, request: "edit my leg day clips with this song",
      clips: ["squat rack, side angle", "lunges across the floor", "talking to camera between sets"],
      text: "Leg day. Four sets of squats, then lunges until I cannot feel anything. Keep your back straight and breathe out on the way up. Last set, let us go.",
      track: { name: "Quellbeat Seven", bpm: 140, first: 0.1, lufs: -7 } }),
    C({ id: "C06", tag: "good and bad retakes", creator: "Inkmoth Draws", seed: 66, request: "edit my painting clips into a process video",
      clips: ["intro to camera, three takes", "overhead, painting the sky", "overhead, the finished lighthouse"],
      takes: [{ id: "T1", line: "So today I'm, I'm painting a light, a lighthouse in gouache.", sharp: 0.78, note: "repeats words" },
        { id: "T2", line: "So today I'm painting a lighthouse in gouache.", sharp: 0.86, note: "clean" },
        { id: "T3", line: "So today I'm painting a lighthouse in gouache.", sharp: 0.32, note: "clean words, focus hunting the whole take" }], best: "T2",
      text: "So today I'm painting a lighthouse in gouache. First a flat sky, then the rocks, then the light itself. The trick is leaving the paper white for the beam.",
      track: { name: "Vantrell Paper", bpm: 90, first: 0.4, lufs: -16 } }),
    C({ id: "C07", tag: "off-centre subject, vertical crop", creator: "Quillstep Runs", seed: 77, request: "make a vertical reel from my run vlog",
      clips: ["landscape 1920×1080, runner talking on the right of frame", "canal path, wide", "ducks on the water"],
      crop: { w: 1920, h: 1080, face: [1330, 1500] },
      text: "Morning run along the canal. Five kilometres, easy pace, no watch today. Just me, the ducks and a very cold wind.",
      track: { name: "Ospry Nine", bpm: 124, first: 0.2, lufs: -14 } }),
    C({ id: "C08", tag: "style note: make it faster", creator: "Lumapan Bakes", seed: 88, request: "make it faster",
      clips: ["previous draft of a bread video", "hands folding dough", "loaf going into the oven"],
      speech: { rate: 1, gap: [0.08, 0.16], pause: [0.9, 1.4] }, note: { kind: "faster", minDrop: 0.25 },
      text: "First the dough. Then fold it in thirds. Rest for ten minutes. Fold again. Into the tin. Bake it hot.",
      track: { name: "Tallowmint", bpm: 120, first: 0.2, lufs: -14 } }),
    C({ id: "C09", tag: "beat change at the drop", creator: "Driftpixel Skate", seed: 4, request: "keep it slow while I talk, then cut on every beat after the drop at 0:08",
      clips: ["talking to camera with the new board", "kickflip attempts", "bowl runs at the park"],
      note: { kind: "drop", at: 8, minRatio: 2 }, tail: 20, lag: { v1: 0.3 },
      text: "New board. Fresh grip tape, softer wheels. Let us see if it holds up.",
      track: { name: "Krellside", bpm: 120, first: 0, lufs: -14 } }),
    C({ id: "C10", tag: "vague note: like my usual ones", creator: "Hollowfig Diary", seed: 1, request: "make it like my usual ones",
      clips: ["notebook on the desk", "rain on the window", "tea being poured"],
      speech: { rate: 1.05, gap: [0.07, 0.15], pause: [0.6, 0.9] },
      note: { kind: "style", meanShot: 1.5, tol: 0.15, maxWordsPerCue: 1.2, memory: "saved style: about 1.5 s per shot, word-by-word captions" },
      text: "Day forty of journaling. Today was slow, rain all morning, so I made tea and wrote three pages. Small days count too.",
      track: { name: "Durnwhistle", bpm: 120, first: 0.1, lufs: -15 } }),
    C({ id: "C11", tag: "good and bad retakes", creator: "Brindle Reads", seed: 121, request: "edit my book review, use my best intro take",
      clips: ["intro to camera, two takes", "book on a shelf", "flipping pages"],
      takes: [{ id: "T1", line: "This book took me a week to, um, to finish and I loved every page.", sharp: 0.9, note: "filler and a restart, sharpest picture" },
        { id: "T2", line: "This book took me a week to finish and I loved every page.", sharp: 0.74, note: "clean, slightly softer" }], best: "T2",
      text: "This book took me a week to finish and I loved every page. No spoilers, but the ending changed how I read the first chapter. Five stars from me.",
      track: { name: "Lindqvar Hours", bpm: 100, first: 0.3, lufs: -15 } }),
    C({ id: "C12", tag: "easy clip", creator: "Saltgrove Travel", seed: 36, request: "edit my harbour walk clips, captions and music",
      clips: ["walking the harbour wall", "fish market stalls", "blue kiosk by the pier"], terms: ["Marrowvik"],
      text: "Walking the harbour in Marrowvik this morning. The fish market opens at six and the boats come in around seven. Best coffee is the little blue kiosk by the pier.",
      track: { name: "Saltreel", bpm: 105, first: 0.25, lufs: -14 } }),
  ];

  // ---- Synthetic timing: words, beats, duration (seeded, so every visit sees the same set) ----
  for (const c of CASES) {
    const r = rng(c.seed), sp = c.speech, u = (a, b) => a + (b - a) * r();
    let t = 0.4; c.words = [];
    for (const raw of c.text.split(/\s+/)) {
      const w = raw.replace(/[^A-Za-z0-9']/g, ""); const d = (0.12 + 0.05 * w.length) * sp.rate * u(0.85, 1.15);
      c.words.push({ w, t0: r3(t), t1: r3(t + d) }); t += d;
      t += /[.!?]$/.test(raw) ? u(...sp.pause) : /,$/.test(raw) ? u(0.2, 0.3) : u(...sp.gap);
    }
    c.dur = r3(Math.max(t + 0.6, c.tail || 0));
    const P = 60 / c.track.bpm; c.beats = [];
    for (let b = c.track.first; b < c.dur; b += P) c.beats.push(r3(b));
  }
  const clearance = (c, t) => { let m = Infinity; for (const w of c.words) { if (t > w.t0 && t < w.t1) return 0; m = Math.min(m, Math.abs(t - w.t0), Math.abs(t - w.t1)); } return m; };
  const nearestBeat = (c, t) => c.beats.reduce((m, b) => Math.min(m, Math.abs(b - t)), Infinity);

  // ---- Two simulated editing versions (they only produce edits; the scorer below never reads these settings) ----
  const VERSIONS = {
    "Edit model v1": { key: "v1", clear: 0.02, reach: 0.5, fallback: "beat", take: "last", crop: "centre", duck: () => -12, gap: 0, lag: 0.05, notes: false },
    "Edit model v2": { key: "v2", clear: 0.04, reach: 1, fallback: "gap", take: "sharpest", crop: "face", duck: (c) => Math.round(c.voice - 12 - c.track.lufs), gap: -3, lag: 0.02, notes: true },
  };
  function cutsFor(c, v, step) {
    const P = 60 / c.track.bpm, out = [];
    const stepAt = (i) => (typeof step === "function" ? step(c.beats[i]) : step);
    for (let k = stepAt(0); k < c.beats.length; k += stepAt(k)) {
      const s = stepAt(k), half = Math.max(1, Math.floor(s * v.reach)); let pick = null;
      for (let d = 0; d <= half && pick === null; d++) for (const i of [k - d, k + d]) if (pick === null && i >= 0 && i < c.beats.length && clearance(c, c.beats[i]) >= v.clear) pick = c.beats[i];
      if (pick === null) {
        if (v.fallback === "beat") pick = c.beats[k];
        else { // middle of the nearest gap that clears words by the same margin, off the beat
          let best = null; for (let i = 0; i + 1 < c.words.length; i++) { const g0 = c.words[i].t1, g1 = c.words[i + 1].t0, m = (g0 + g1) / 2; if (g1 - g0 >= 2 * v.clear && (best === null || Math.abs(m - c.beats[k]) < Math.abs(best - c.beats[k]))) best = m; }
          pick = best !== null && Math.abs(best - c.beats[k]) < s * P ? r3(best) : null;
        }
      }
      if (pick !== null && pick > 0.5 && pick < c.dur - 0.5 && !out.some((x) => Math.abs(x - pick) < 0.25)) out.push(pick);
    }
    return out.sort((a, b) => a - b);
  }
  function captionsFor(c, v, size) {
    const rules = c.asr[v.key] || {}, lag = c.lag[v.key] !== undefined ? c.lag[v.key] : v.lag, hyp = [];
    c.words.forEach((w) => { const rep = rules[w.w]; if (!rep) return hyp.push({ w: w.w, t0: w.t0, t1: w.t1 }); const d = (w.t1 - w.t0) / rep.length; rep.forEach((x, j) => hyp.push({ w: x, t0: w.t0 + j * d, t1: w.t0 + (j + 1) * d })); });
    const cues = []; for (let i = 0; i < hyp.length; i += size) { const g = hyp.slice(i, i + size); cues.push({ t0: r3(g[0].t0 + lag), t1: r3(g[g.length - 1].t1 + lag), text: g.map((x) => x.w).join(" ") }); }
    return cues;
  }
  function runVersion(v) {
    const res = {};
    for (const c of CASES) {
      let step = c.every, size = 3;
      if (v.notes && c.note) {
        if (c.note.kind === "faster") step = c.every / 2;
        if (c.note.kind === "drop") step = (t) => (t < c.note.at ? c.every : 1);
        if (c.note.kind === "style") { step = Math.round(c.note.meanShot / (60 / c.track.bpm)); size = 1; }
      }
      const o = { cuts: cutsFor(c, v, step), captions: captionsFor(c, v, size), mix: { speechDb: v.duck(c), gapDb: v.gap } };
      if (c.takes) o.take = v.take === "last" ? c.takes[c.takes.length - 1].id : c.takes.reduce((a, b) => (b.sharp > a.sharp ? b : a)).id;
      if (c.crop) { const cw = c.crop.h * 9 / 16, fc = (c.crop.face[0] + c.crop.face[1]) / 2; o.cropX = r3(v.crop === "centre" ? (c.crop.w - cw) / 2 : Math.min(c.crop.w - cw, Math.max(0, fc - cw / 2))); }
      res[c.id] = o;
    }
    return res;
  }
  // The previous draft for the "make it faster" case is what v1 would cut by default.
  CASES.forEach((c) => { if (c.note && c.note.kind === "faster") c.note.prevCuts = cutsFor(c, VERSIONS["Edit model v1"], c.every); });

  // ---- Scorer: reads only the case (hand-marked rules, transcript, beats) and the edit JSON ----
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);
  function align(ref, hyp) { // word-level Levenshtein with backtrace; returns errors and, for each hyp word, the ref index it lines up with
    const n = ref.length, m = hyp.length, D = [...Array(n + 1)].map((_, i) => [...Array(m + 1)].map((_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
    const map = Array(m).fill(-1); let i = n, j = m;
    while (i > 0 && j > 0) { if (D[i][j] === D[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1)) { map[j - 1] = i - 1; i--; j--; } else if (D[i][j] === D[i - 1][j] + 1) i--; else j--; }
    return { errors: D[n][m], map };
  }
  const meanShot = (cuts, dur) => dur / (cuts.length + 1);
  function score(c, o) {
    const checks = [], m = { cuts: 0, clean: 0, err: 0, n: c.words.length, terms: 0, termsOk: 0, off: 0, offN: 0 };
    const add = (fam, name, pass, detail) => checks.push({ fam, name, pass: !!pass, detail });
    if (!o || typeof o !== "object") { add("Clean cuts", "edit present", false, "no edit for this case"); return { checks, m }; }
    const cuts = Array.isArray(o.cuts) ? o.cuts.map(Number).filter(isFinite) : [], bad = [];
    cuts.forEach((t) => { m.cuts++; const cl = clearance(c, t), nb = nearestBeat(c, t), ok = cl >= RULE.pad && nb <= RULE.beatTol; if (ok) m.clean++; else bad.push(`${t.toFixed(2)} s: ${cl < RULE.pad ? (cl === 0 ? "inside a word" : `only ${Math.round(cl * 1000)} ms from a word`) : ""}${cl < RULE.pad && nb > RULE.beatTol ? ", " : ""}${nb > RULE.beatTol ? `${Math.round(nb * 1000)} ms off the beat` : ""}`); });
    add("Clean cuts", "every cut clears words by 30 ms and sits within 50 ms of a beat", cuts.length && !bad.length, cuts.length ? `${m.clean}/${m.cuts} clean${bad.length ? "; " + bad.slice(0, 3).join("; ") + (bad.length > 3 ? ` (+${bad.length - 3} more)` : "") : ""}` : "no cuts");
    const cues = Array.isArray(o.captions) ? o.captions : [], refRaw = c.words.map((w) => w.w), ref = norm(refRaw.join(" "));
    const hypRaw = [], hyp = [], cueStart = [];
    cues.forEach((q) => { const ws = norm(q.text || ""); cueStart.push({ idx: hyp.length, t0: +q.t0, n: ws.length }); ws.forEach((w) => hyp.push(w)); String(q.text || "").split(/\s+/).forEach((w) => { const x = w.replace(/[^A-Za-z0-9']/g, ""); if (x) hypRaw.push(x); }); });
    const al = align(ref, hyp); m.err = al.errors; const wer = al.errors / ref.length;
    add("Captions", "word error rate at most 10%", wer <= RULE.maxWer, `WER ${(wer * 100).toFixed(1)}% (${al.errors} errors in ${ref.length} words)`);
    if (c.terms.length) {
      const hj = " " + hypRaw.join(" ") + " ", miss = [];
      for (const term of c.terms) { const need = (" " + refRaw.join(" ") + " ").split(" " + term + " ").length - 1, got = hj.split(" " + term + " ").length - 1; m.terms += need; m.termsOk += Math.min(need, got); if (got < need) miss.push(`${term} ${got}/${need}`); }
      add("Captions", `brand names and slang written exactly: ${c.terms.join(", ")}`, !miss.length, miss.length ? "missed: " + miss.join(", ") : "all exact");
    }
    const offs = cueStart.filter((q) => q.n && al.map[q.idx] >= 0).map((q) => Math.abs(q.t0 - c.words[al.map[q.idx]].t0));
    offs.forEach((x) => { m.off += x; m.offN++; });
    const mo = offs.length ? m.off / m.offN : Infinity;
    add("Captions", "captions start within 120 ms of the spoken word", mo <= RULE.maxOffset, offs.length ? `mean offset ${Math.round(mo * 1000)} ms over ${offs.length} cues` : "no timed cues");
    const mix = o.mix || {}, marg = c.voice - (c.track.lufs + Number(mix.speechDb));
    add("Mix", "voice at least 10 dB above music under speech", marg >= RULE.margin, isFinite(marg) ? `voice ${c.voice} LUFS, track ${c.track.lufs} LUFS, ducked ${mix.speechDb} dB: margin ${marg} dB` : "no mix levels");
    add("Mix", "music stays up between lines (no more than 6 dB down)", Number(mix.gapDb) >= RULE.gapMin, `music ${mix.gapDb} dB between lines`);
    if (c.takes) { const tk = c.takes.find((x) => x.id === o.take); add("Takes", `keeps the hand-marked best take (${c.best})`, o.take === c.best, tk ? `kept ${tk.id}: ${tk.note}, sharpness ${tk.sharp}` : "no take chosen"); }
    if (c.crop) {
      const cw = c.crop.h * 9 / 16, x0 = Number(o.cropX), [f0, f1] = c.crop.face, inside = Math.max(0, Math.min(f1, x0 + cw) - Math.max(f0, x0)) / (f1 - f0);
      add("Crop", "the whole face stays inside the 9:16 crop", inside >= 0.98, isFinite(x0) ? `crop x ${x0.toFixed(0)} to ${(x0 + cw).toFixed(0)} px, face ${f0} to ${f1} px: ${Math.round(inside * 100)}% of the face inside` : "no crop");
    }
    if (c.note) {
      const n = c.note;
      if (n.kind === "faster") { const a = meanShot(n.prevCuts, c.dur), b = meanShot(cuts, c.dur), drop = 1 - b / a; add("Notes", "‘make it faster’: mean shot at least 25% shorter than the last draft", drop >= n.minDrop, `last draft ${a.toFixed(2)} s per shot, this edit ${b.toFixed(2)} s (${drop >= 0 ? Math.round(drop * 100) + "% shorter" : Math.round(-drop * 100) + "% longer"})`); }
      if (n.kind === "drop") { const pre = cuts.filter((t) => t < n.at).length / n.at, post = cuts.filter((t) => t >= n.at).length / (c.dur - n.at), ratio = pre ? post / pre : post ? Infinity : 0; add("Notes", "cuts at least twice as often after the drop at 0:08", ratio >= n.minRatio, `${pre.toFixed(2)} cuts/s before, ${post.toFixed(2)} cuts/s after (×${isFinite(ratio) ? ratio.toFixed(1) : "∞"})`); }
      if (n.kind === "style") {
        const ms = meanShot(cuts, c.dur), wpc = cueStart.length ? hyp.length / cueStart.length : Infinity;
        add("Notes", "pace matches the saved style (1.5 s per shot ±15%)", Math.abs(ms - n.meanShot) / n.meanShot <= n.tol, `${ms.toFixed(2)} s per shot`);
        add("Notes", "word-by-word captions, as saved", wpc <= n.maxWordsPerCue, `${wpc.toFixed(1)} words per caption`);
      }
    }
    return { checks, m };
  }
  const FAMS = ["Clean cuts", "Captions", "Mix", "Takes", "Crop", "Notes"];
  function scoreAll(edits) {
    const per = {}, T = { cuts: 0, clean: 0, err: 0, n: 0, terms: 0, termsOk: 0, off: 0, offN: 0, passed: 0 }, fam = {};
    FAMS.forEach((f) => (fam[f] = [0, 0]));
    for (const c of CASES) { const s = score(c, edits[c.id]); per[c.id] = s; for (const k in s.m) T[k] += s.m[k]; if (s.checks.every((x) => x.pass)) T.passed++; s.checks.forEach((x) => { fam[x.fam][1]++; if (x.pass) fam[x.fam][0]++; }); }
    return { per, T, fam };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const runs = {}; Object.keys(VERSIONS).forEach((k) => (runs[k] = runVersion(VERSIONS[k])));
  const scores = {}; Object.keys(runs).forEach((k) => (scores[k] = scoreAll(runs[k])));
  const base = Object.keys(VERSIONS)[0];
  let cur = Object.keys(VERSIONS)[1], sel = "C02";
  const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${esc(t)}</span>`;

  function timeline(c, o, s) {
    const W = 860, x = (t) => 10 + (t / c.dur) * (W - 20), cuts = (o && o.cuts) || [], cues = (o && o.captions) || [];
    const termSet = new Set(c.terms.flatMap((t) => t.split(" ")));
    const words = c.words.map((w) => `<rect x="${x(w.t0).toFixed(1)}" y="30" width="${Math.max(1, x(w.t1) - x(w.t0)).toFixed(1)}" height="16" rx="2" fill="${termSet.has(w.w) ? "#f0b44c" : "#c9ccd6"}"><title>${esc(w.w)} ${w.t0}–${w.t1} s</title></rect>`).join("");
    const beats = c.beats.map((b) => `<line x1="${x(b).toFixed(1)}" x2="${x(b).toFixed(1)}" y1="20" y2="26" stroke="#5d6170" stroke-width="1"/>`).join("");
    const cl = cuts.map((t) => { const ok = clearance(c, t) >= RULE.pad && nearestBeat(c, t) <= RULE.beatTol; return `<line x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="14" y2="104" stroke="${ok ? "#1f7a4d" : "#b3261e"}" stroke-width="2"><title>cut ${t} s</title></line>`; }).join("");
    const cq = cues.map((q) => `<rect x="${x(+q.t0).toFixed(1)}" y="56" width="${Math.max(1, x(+q.t1) - x(+q.t0)).toFixed(1)}" height="14" rx="2" fill="#e8eefe" stroke="#2f5bea" stroke-width=".6"><title>${esc(q.text)}</title></rect>`).join("");
    const mix = (o && o.mix) || {}, y = (db) => 80 + Math.min(22, Math.max(0, -Number(db) || 0) * 0.9);
    let mp = ""; let prev = 0;
    c.words.forEach((w, i) => { const gapEnd = w.t0, speechEnd = (c.words[i + 1] && c.words[i + 1].t0 - w.t1 < 0.2) ? c.words[i + 1].t0 : w.t1; mp += `M${x(prev).toFixed(1)} ${y(mix.gapDb)}H${x(gapEnd).toFixed(1)}M${x(gapEnd).toFixed(1)} ${y(mix.speechDb)}H${x(speechEnd).toFixed(1)}`; prev = speechEnd; });
    mp += `M${x(prev).toFixed(1)} ${y(mix.gapDb)}H${x(c.dur).toFixed(1)}`;
    const ticks = []; for (let t = 0; t <= c.dur; t += 2) ticks.push(`<text x="${x(t).toFixed(1)}" y="118" font-size="9" fill="#5d6170" text-anchor="middle">${t}s</text>`);
    return `<svg viewBox="0 0 ${W} 122" style="width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px">
      <text x="10" y="11" font-size="9" fill="#5d6170">beats · words (orange: brand or slang) · captions · music level (lower = quieter) · cuts (green clean, red not)</text>
      ${beats}${words}${cq}<path d="${mp}" stroke="#8a5a00" stroke-width="1.5" fill="none"/>${cl}${ticks.join("")}</svg>`;
  }
  function cropSvg(c, o) {
    const k = 300 / c.crop.w, cw = c.crop.h * 9 / 16, x0 = Number(o && o.cropX);
    return `<svg viewBox="0 0 304 172" style="width:100%;max-width:320px;height:auto"><rect x="2" y="2" width="300" height="${c.crop.h * k}" fill="#eef0f4" stroke="#5d6170"/>
      <rect x="${2 + c.crop.face[0] * k}" y="40" width="${(c.crop.face[1] - c.crop.face[0]) * k}" height="40" rx="12" fill="#f0b44c"><title>face</title></rect>
      ${isFinite(x0) ? `<rect x="${2 + x0 * k}" y="2" width="${cw * k}" height="${c.crop.h * k}" fill="none" stroke="#2f5bea" stroke-width="2.5"/>` : ""}
      <text x="6" y="166" font-size="10" fill="#5d6170">1920×1080 source · orange face box · blue 9:16 crop</text></svg>`;
  }
  function render() {
    const S = scores[cur], T = S.T, B = scores[base];
    $("vyr-tabs").innerHTML = Object.keys(scores).map((k) => `<button class="${k === cur ? "on" : ""}" data-v="${esc(k)}">${esc(k)}</button>`).join("");
    Array.from($("vyr-tabs").querySelectorAll("button")).forEach((b) => (b.onclick = () => { cur = b.getAttribute("data-v"); render(); }));
    const notes = S.fam.Notes;
    $("vyr-stats").innerHTML = [["cases fully passed", `${T.passed}/${CASES.length}`], ["clean cuts", `${T.clean}/${T.cuts}`], ["caption WER", `${(T.err / T.n * 100).toFixed(1)}%`],
      ["brand and slang terms exact", `${T.termsOk}/${T.terms}`], ["mean caption offset", `${T.offN ? Math.round(T.off / T.offN * 1000) : "–"} ms`], ["note checks followed", `${notes[0]}/${notes[1]}`]]
      .map(([l, v]) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`).join("");
    $("vyr-cmp").innerHTML = `<table><tr><th>Check family</th>${Object.keys(scores).map((k) => `<th>${esc(k)}</th>`).join("")}</tr>${FAMS.map((f) => `<tr><td>${f}</td>${Object.keys(scores).map((k) => { const [a, b] = scores[k].fam[f]; return `<td>${a}/${b}</td>`; }).join("")}</tr>`).join("")}</table>`;
    $("vyr-table").innerHTML = `<table><tr><th>Case</th><th>Creator asks</th><th>Planted</th>${FAMS.map((f) => `<th>${f}</th>`).join("")}</tr>${CASES.map((c) => {
      const ch = S.per[c.id].checks; return `<tr data-c="${c.id}" style="cursor:pointer;${c.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${c.id}</td><td class="small">${esc(c.request)}</td><td class="small">${esc(c.tag)}</td>${FAMS.map((f) => { const xs = ch.filter((x) => x.fam === f); return `<td>${xs.length ? pill(xs.every((x) => x.pass), `${xs.filter((x) => x.pass).length}/${xs.length}`) : '<span class="small note">–</span>'}</td>`; }).join("")}</tr>`; }).join("")}</table>`;
    Array.from($("vyr-table").querySelectorAll("tr[data-c]")).forEach((tr) => (tr.onclick = () => { sel = tr.getAttribute("data-c"); render(); }));
    const c = CASES.find((x) => x.id === sel), o = runs[cur][c.id], s = S.per[c.id];
    $("vyr-detail").innerHTML = `<div class="card"><div class="label">${c.id} · ${esc(c.creator)} (invented creator) · track ‘${esc(c.track.name)}’ (invented), ${c.track.bpm} BPM · ${c.dur.toFixed(1)} s</div>
      <p style="margin:6px 0"><span class="pill info">creator</span> ‘${esc(c.request)}’</p>
      <div class="small note">Clips (described, no footage): ${c.clips.map(esc).join(" · ")}${c.note && c.note.memory ? ` · ${esc(c.note.memory)}` : ""}</div>
      <div class="small" style="margin:6px 0"><b>Transcript:</b> ${esc(c.text)}</div>
      ${c.takes ? `<div class="tablewrap"><table><tr><th>Take</th><th>Line</th><th>Sharpness</th><th>Hand note</th></tr>${c.takes.map((t) => `<tr><td class="mono">${t.id}${t.id === c.best ? " ★" : ""}</td><td class="small">${esc(t.line)}</td><td>${t.sharp}</td><td class="small">${esc(t.note)}</td></tr>`).join("")}</table></div>` : ""}
      ${timeline(c, o, s)}${c.crop ? cropSvg(c, o) : ""}
      <div style="margin-top:8px">${s.checks.map((x) => `<div class="small" style="margin:4px 0">${pill(x.pass, x.pass ? "keeps" : "misses")} <b>${esc(x.fam)}:</b> ${esc(x.name)} <span class="note">· ${esc(x.detail)}</span></div>`).join("")}</div></div>`;
    const reg = [], fix = [];
    if (cur !== base) CASES.forEach((cc) => scores[cur].per[cc.id].checks.forEach((x) => { const y = B.per[cc.id].checks.find((z) => z.name === x.name); if (y && y.pass && !x.pass) reg.push(`${cc.id} ${x.fam}: ${x.name}`); if (y && !y.pass && x.pass) fix.push(cc.id); }));
    $("vyr-reg").innerHTML = cur === base ? `<span class="small note">${esc(base)} is the baseline. Pick another version to see what it fixed and what it broke.</span>` :
      `<div class="small">${pill(!reg.length, `${reg.length} regression${reg.length === 1 ? "" : "s"} vs ${base}`)} ${reg.map(esc).join("; ")}</div><div class="small" style="margin-top:4px"><span class="pill info">${fix.length} checks fixed</span> in ${[...new Set(fix)].join(", ") || "no cases"}</div>`;
    $("vyr-json").value = JSON.stringify(runs[cur], null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("vyr-run").onclick = () => {
      let e; try { e = JSON.parse($("vyr-json").value); } catch (err) { $("vyr-msg").textContent = "Not valid JSON: " + err.message; return; }
      if (!e || typeof e !== "object" || Array.isArray(e)) { $("vyr-msg").textContent = "Expected an object keyed by case id (C01 to C12)."; return; }
      runs["My edits"] = e; scores["My edits"] = scoreAll(e); cur = "My edits"; $("vyr-msg").textContent = ""; render();
    };
    render();
  });
})();
