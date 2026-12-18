/* Piano feedback test set (demo). Four short course-style exercises, played as simulated takes (clean, or with mistakes
   placed on purpose) on three simulated pianos and through three simulated microphones. A simulated transcription
   front-end turns each take into detected notes; two synthetic versions of an AI feedback engine turn those into teacher
   marks, and the scorer counts missed mistakes and false alarms per piano and microphone. Everything is generated in the
   browser from fixed seeds; there is no real audio or real model here. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const median = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const nn = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

  // Exercises written for this demo (4/4, four bars). Each onset: [beat, length in beats, MIDI notes].
  const ARP = (ns, bass, bar) => ns.concat(ns).map((n, i) => [bar * 4 + i / 2, 0.5, i === 0 ? [bass, n] : [n]]);
  const PIECES = [
    { name: "Five-finger melody in C", bpm: 80, on: [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 64, 65, 64, 62, 60].map((n, i) => [i, 1, [n]]) },
    { name: "Block chords C, G, Am, F", bpm: 76, on: [[48, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 60, 65, 69]].flatMap((ch, b) => [[b * 4, 2, ch], [b * 4 + 2, 2, ch]]) },
    { name: "Melody over chords", bpm: 72, on: [[64, 65, 67, 64], [62, 64, 65, 62], [60, 62, 64, 60], [65, 64, 62, 60]].flatMap((m, b) => m.map((n, i) => [b * 4 + i, 1, i === 0 ? [[48, 55], [43, 50], [45, 52], [41, 48]][b].concat(n) : [n]])) },
    { name: "Broken chords in A minor", bpm: 90, on: [[[57, 60, 64, 60], 45], [[53, 57, 60, 57], 41], [[55, 60, 64, 60], 48], [[56, 59, 64, 59], 40]].flatMap(([ns, bass], b) => ARP(ns, bass, b)) },
  ];
  const LEAD = 500;
  PIECES.forEach((p) => { p.beatMs = 60000 / p.bpm; p.onsets = p.on.map(([beat, len, notes], idx) => ({ idx, t: LEAD + beat * p.beatMs, len: len * p.beatMs, notes: notes.slice().sort((a, b) => a - b), bar: Math.floor(beat / 4) })); });

  // Simulated recording conditions. cents = tuning offset and spread; ghost = chance of a detected octave overtone on loud notes.
  const PIANOS = [{ name: "Grand, in tune", cents: 0, spread: 3, ghost: 0 }, { name: "Bright upright", cents: 5, spread: 5, ghost: 0.4 }, { name: "Upright, 45 cents flat", cents: -45, spread: 9, ghost: 0.05 }];
  const MICS = [{ name: "USB mic", lat: 12, jit: 6, agc: 0, lowCut: 0 }, { name: "Laptop mic", lat: 35, jit: 12, agc: 0.35, lowCut: 0 }, { name: "Phone mic", lat: 140, jit: 22, agc: 0.1, lowCut: 0.5 }];
  const TYPES = ["wrong note", "missed chord tone", "early entry", "late entry", "uneven tempo"];

  // Build the test set: 9 conditions x 4 takes (2 clean, 2 with two planted mistakes each).
  function plantMistakes(p, r, wantTypes) {
    const out = [], usedOn = new Set(), usedBar = new Set();
    for (const want of wantTypes) {
      for (let k = 0; k < TYPES.length; k++) {
        const type = TYPES[(TYPES.indexOf(want) + k) % TYPES.length]; let m = null;
        if (type === "uneven tempo") { const perBar = p.onsets.filter((o) => o.bar === 1).length; const bar = 1 + Math.floor(r() * 2); if (perBar >= 4 && !usedBar.has(bar) && !p.onsets.some((o) => o.bar === bar && usedOn.has(o.idx))) m = { type, bar, factor: r() < 0.6 ? 0.8 : 1.22 }; }
        else {
          const ok = p.onsets.filter((o) => o.idx > 0 && !usedOn.has(o.idx) && !usedBar.has(o.bar) && (type !== "missed chord tone" || o.notes.length > 1));
          if (ok.length) {
            const o = ok[Math.floor(r() * ok.length)];
            if (type === "missed chord tone") { const bass = o.notes[0] < 48 && r() < 0.5; m = { type, idx: o.idx, note: bass ? o.notes[0] : o.notes[1] }; }
            else if (type === "wrong note") { const note = o.notes[o.notes.length - 1]; const d = [1, -1, 2, -2].find((x) => !o.notes.includes(note + x)); m = { type, idx: o.idx, note, to: note + d }; }
            else m = { type, idx: o.idx, shift: (type === "early entry" ? -1 : 1) * (150 + 70 * r()) };
          }
        }
        if (m) { if (m.bar !== undefined) usedBar.add(m.bar); else { usedOn.add(m.idx); usedOn.add(m.idx - 1); usedOn.add(m.idx + 1); } out.push(m); break; }
      }
    }
    return out;
  }
  function playTake(p, mistakes, r) {
    const played = [];
    for (const o of p.onsets) {
      // a rushed or dragged bar moves everything after it too: the student carries on from where the bar ended
      const before = mistakes.filter((m) => m.type === "uneven tempo" && m.bar < o.bar).reduce((a, m) => a + (m.factor - 1) * 4 * p.beatMs, 0);
      let t = o.t + before; const tempo = mistakes.find((m) => m.type === "uneven tempo" && m.bar === o.bar);
      if (tempo) { const b0 = LEAD + o.bar * 4 * p.beatMs; t = b0 + before + (o.t - b0) * tempo.factor; }
      const ent = mistakes.find((m) => m.idx === o.idx && m.shift); if (ent) t += ent.shift;
      const jit = 12 * gauss(r);
      for (const n of o.notes) {
        if (mistakes.some((m) => m.type === "missed chord tone" && m.idx === o.idx && m.note === n)) continue;
        const w = mistakes.find((m) => m.type === "wrong note" && m.idx === o.idx && m.note === n);
        const top = n === o.notes[o.notes.length - 1], v = (top ? 70 : n < 48 ? 58 : 52) + 14 * r();
        played.push({ midi: w ? w.to : n, t: t + jit + 6 * gauss(r), v, len: o.len * 0.9 });
      }
    }
    return played;
  }
  function detect(played, piano, mic, r) {
    const det = [];
    for (const n of played) {
      if (mic.lowCut && n.midi < 48 && r() < mic.lowCut) continue;
      const chord = played.filter((x) => Math.abs(x.t - n.t) < 40).length >= 3;
      if (mic.agc && chord && n.v < 62 && r() < mic.agc) continue;
      const t = n.t + mic.lat + mic.jit * gauss(r), f = n.midi + (piano.cents + piano.spread * gauss(r)) / 100;
      det.push({ t, f, v: n.v });
      if (piano.ghost && n.v >= 62 && r() < piano.ghost) det.push({ t: t + 5, f: f + 12, v: n.v - 25, ghost: true });
    }
    return det.sort((a, b) => a.t - b.t);
  }
  const TAKES = [];
  { const r = rng(2026); let rot = 0;
    PIANOS.forEach((piano, pi) => MICS.forEach((mic, mi) => { for (let k = 0; k < 4; k++) {
      const piece = (pi * 3 + mi + k) % 4, p = PIECES[piece], clean = k % 2 === 0;
      const mistakes = clean ? [] : plantMistakes(p, r, [TYPES[rot++ % 5], TYPES[rot++ % 5]]);
      const played = playTake(p, mistakes, r), det = detect(played, piano, mic, r);
      TAKES.push({ id: `T${String(TAKES.length + 1).padStart(2, "0")}`, piece, pi, mi, mistakes, played, det, gold: mistakes.map((m) => `${m.type}@${m.bar !== undefined ? "bar " + (m.bar + 1) : m.idx}`) });
    } })); }

  // Two synthetic versions of the feedback engine. v2 estimates tuning and input latency from the take, ignores octave
  // overtones, and forgives a missing bass note below C3 (phones lose low notes), which also hides real missed bass notes.
  const VERSIONS = {
    "Feedback engine v1 (synthetic)": { latMs: 60, tune: false, ghost: false, forgiveBass: false, thr: 90, local: false },
    "Feedback engine v2 (synthetic)": { latMs: null, tune: true, ghost: true, forgiveBass: true, thr: 110, local: true },
  };
  function feedback(ver, p, det) {
    let off = 0;
    if (ver.tune) { let x = 0, y = 0; det.forEach((d) => { const a = 2 * Math.PI * (d.f - Math.round(d.f)); x += Math.cos(a); y += Math.sin(a); }); off = Math.atan2(y, x) / (2 * Math.PI); }
    const bar1 = p.onsets.filter((o) => o.bar === 0), lat = ver.latMs !== null ? ver.latMs : median(det.filter((d) => d.t < LEAD + 4 * p.beatMs + 300).map((d) => { const o = bar1.reduce((a, b) => (Math.abs(b.t - d.t) < Math.abs(a.t - d.t) ? b : a)); return d.t - o.t; }).filter((x) => Math.abs(x) < 400)); // v2: latency from the first bar
    const D = det.map((d) => ({ ...d, pitch: Math.round(d.f - off), tt: d.t - lat, used: false })), marks = new Map(), dev = {};
    const mark = (type, key, why) => { const k = `${type}@${key}`; if (!marks.has(k)) marks.set(k, why); };
    let drift = 0; // score following: look for each onset where the previous one was actually played
    for (const o of p.onsets) {
      const near = (w) => D.filter((d) => !d.used && Math.abs(d.tt - o.t - drift) <= w);
      const devs = [], missing = [];
      for (const n of o.notes) { const d = near(250).find((x) => x.pitch === n); if (d) { d.used = true; devs.push(d.tt - o.t); } else missing.push(n); }
      let extras = near(120).filter((d) => !o.notes.includes(d.pitch));
      if (ver.ghost) extras = extras.filter((d) => { const g = [12, 19, 24].some((k) => o.notes.includes(d.pitch - k)); if (g) d.used = true; return !g; });
      for (const n of missing.slice()) { const e = extras.shift(); if (e) { e.used = true; missing.splice(missing.indexOf(n), 1); mark("wrong note", o.idx, `${nn(n)} expected, heard ${nn(e.pitch)}`); } }
      for (const n of missing) { if (o.notes.length > 1) { if (!(ver.forgiveBass && n < 48)) mark("missed chord tone", o.idx, `${nn(n)} not heard`); } else mark("missed note", o.idx, `${nn(n)} not heard`); }
      for (const e of extras) { e.used = true; mark("wrong note", o.idx, `extra ${nn(e.pitch)} heard`); }
      if (devs.length) { dev[o.idx] = median(devs); drift = dev[o.idx]; }
    }
    const unevenBars = new Set();
    for (let b = 0; b < 4; b++) {
      const os = p.onsets.filter((o) => o.bar === b && dev[o.idx] !== undefined); if (os.length < 4) continue;
      const ratios = os.slice(1).map((o, i) => (o.t + dev[o.idx] - os[i].t - dev[os[i].idx]) / (o.t - os[i].t));
      const m = median(ratios); if (Math.abs(m - 1) > 0.12) { unevenBars.add(b); mark("uneven tempo", `bar ${b + 1}`, `${m < 1 ? "rushed" : "dragged"}: notes ${Math.round(Math.abs(1 - m) * 100)}% ${m < 1 ? "closer" : "further apart"} than written`); }
    }
    // v1 times each entry against the metronome grid; v2 against the student's own pulse (median of the two entries either side)
    for (const o of p.onsets) {
      if (unevenBars.has(o.bar) || dev[o.idx] === undefined) continue;
      const nb = [-2, -1, 1, 2].map((k) => dev[o.idx + k]).filter((x) => x !== undefined), d = ver.local && nb.length ? dev[o.idx] - median(nb) : dev[o.idx]; if (d > ver.thr) mark("late entry", o.idx, `${Math.round(d)} ms late`); if (d < -ver.thr) mark("early entry", o.idx, `${Math.round(-d)} ms early`);
    }
    return { marks, lat, off };
  }
  function scoreAll(vName) {
    const ver = VERSIONS[vName], cells = PIANOS.map(() => MICS.map(() => ({ planted: 0, missed: 0, fa: 0, takes: 0 }))), byType = Object.fromEntries(TYPES.map((t) => [t, { planted: 0, caught: 0, fa: 0 }])), res = {};
    for (const tk of TAKES) {
      const f = feedback(ver, PIECES[tk.piece], tk.det), got = [...f.marks.keys()], c = cells[tk.pi][tk.mi];
      const missed = tk.gold.filter((g) => !f.marks.has(g)), fa = got.filter((g) => !tk.gold.includes(g));
      c.takes++; c.planted += tk.gold.length; c.missed += missed.length; c.fa += fa.length;
      tk.gold.forEach((g) => { const t = g.split("@")[0]; byType[t].planted++; if (f.marks.has(g)) byType[t].caught++; });
      fa.forEach((g) => { const t = g.split("@")[0]; (byType[t] || (byType[t] = { planted: 0, caught: 0, fa: 0 })).fa++; });
      res[tk.id] = { f, missed, fa };
    }
    const tot = cells.flat().reduce((a, c) => ({ planted: a.planted + c.planted, missed: a.missed + c.missed, fa: a.fa + c.fa }), { planted: 0, missed: 0, fa: 0 });
    tot.cleanWithAlarm = TAKES.filter((t) => !t.gold.length && res[t.id].fa.length).length;
    return { cells, byType, res, tot };
  }

  // ---------- rendering ----------
  let vName = Object.keys(VERSIONS)[0], sel = 0; const S = {};
  function roll(tk, f) {
    const p = PIECES[tk.piece], W = 900, H = 230, L = 40, R = 8, T = 18, B = 22;
    const pitches = p.onsets.flatMap((o) => o.notes).concat(tk.det.map((d) => Math.round(d.f - f.off))), lo = Math.min(...pitches) - 1, hi = Math.max(...pitches) + 1;
    const end = LEAD + 16 * p.beatMs + 300, x = (t) => L + (t / end) * (W - L - R), y = (m) => T + ((hi - m) / (hi - lo)) * (H - T - B), rh = Math.max(3, (H - T - B) / (hi - lo) - 1);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Piano roll of the take">`;
    for (let b = 0; b <= 4; b++) { const xb = x(LEAD + b * 4 * p.beatMs); s += `<line x1="${xb}" x2="${xb}" y1="${T}" y2="${H - B}" stroke="#d9d7cf"/>${b < 4 ? `<text x="${xb + 3}" y="${H - 7}" font-size="11" fill="#5d6170">bar ${b + 1}</text>` : ""}`; }
    for (let m = lo; m <= hi; m++) if (m % 12 === 0) s += `<text x="${L - 4}" y="${y(m) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${nn(m)}</text><line x1="${L}" x2="${W - R}" y1="${y(m)}" y2="${y(m)}" stroke="#f0efe9"/>`;
    p.onsets.forEach((o) => o.notes.forEach((n) => (s += `<rect x="${x(o.t)}" y="${y(n) - rh / 2}" width="${x(o.len * 0.92) - x(0)}" height="${rh}" fill="#e3e1da" rx="2"/>`)));
    tk.det.forEach((d) => { const m = Math.round(d.f - f.off); s += `<rect x="${x(d.t - f.lat)}" y="${y(m) - rh / 2 + 1}" width="7" height="${rh - 2}" fill="${d.ghost ? "#a15fb0" : "#2f5bea"}" rx="1.5"/>`; });
    const keyX = (key) => { const b = /^bar (\d)/.exec(key); return b ? x(LEAD + (+b[1] - 1) * 4 * p.beatMs + 2 * p.beatMs) : x(p.onsets[+key].t); };
    const all = new Set([...tk.gold, ...f.marks.keys()]);
    [...all].forEach((k, i) => { const [type, key] = k.split("@"), g = tk.gold.includes(k), e = f.marks.has(k), col = g && e ? "#1f7a4d" : g ? "#b3261e" : "#c08a2c"; s += `<text x="${keyX(key)}" y="${12 + (i % 2) * 0}" font-size="12" font-weight="700" text-anchor="middle" fill="${col}">${g && e ? "✓" : g ? "!" : "?"}</text><line x1="${keyX(key)}" x2="${keyX(key)}" y1="${T - 2}" y2="${H - B}" stroke="${col}" stroke-dasharray="3 3" opacity="0.7"/>`; void type; });
    return s + `</svg><div class="row small note" style="gap:14px"><span><span style="display:inline-block;width:14px;height:8px;background:#e3e1da"></span> written notes</span><span><span style="display:inline-block;width:8px;height:8px;background:#2f5bea"></span> detected notes (after this version's latency and tuning estimate)</span><span><span style="display:inline-block;width:8px;height:8px;background:#a15fb0"></span> overtone detected as a note</span><span style="color:#1f7a4d">✓ mistake caught</span><span style="color:#b3261e">! mistake missed</span><span style="color:#c08a2c">? false alarm</span></div>`;
  }
  function renderTake() {
    const tk = TAKES[sel], sc = S[vName], r = sc.res[tk.id], p = PIECES[tk.piece];
    const why = (k) => (r.f.marks.get(k) ? esc(r.f.marks.get(k)) : "");
    const lbl = (k) => { const [type, key] = k.split("@"); return `${esc(type)} · ${/^bar/.test(key) ? key : "note " + (+key + 1) + " (bar " + (p.onsets[+key].bar + 1) + ")"}`; };
    const rows = [...tk.gold.map((g) => `<tr><td>${lbl(g)}</td><td><span class="pill info">teacher mark</span></td><td>${r.f.marks.has(g) ? `<span class="pill good">caught</span> ${why(g)}` : '<span class="pill bad">missed</span>'}</td></tr>`),
      ...r.fa.map((k) => `<tr><td>${lbl(k)}</td><td><span class="note">not marked</span></td><td><span class="pill warn">false alarm</span> ${why(k)}</td></tr>`)].join("");
    document.getElementById("am-take").innerHTML = `<div class="label">${tk.id} · ${esc(p.name)} (${p.bpm} bpm) · ${esc(PIANOS[tk.pi].name)} · ${esc(MICS[tk.mi].name)} · ${tk.gold.length ? tk.gold.length + " mistakes placed" : "clean take"}</div>${roll(tk, r.f)}
      <div class="note" style="margin:6px 0 10px">This version ${VERSIONS[vName].latMs !== null ? "assumes an input latency of " + VERSIONS[vName].latMs + " ms and an in-tune piano" : `estimated input latency at ${Math.round(r.f.lat)} ms from the first bar and tuning at ${Math.round(r.f.off * 100)} cents`}. Simulated microphone latency for this take: ${MICS[tk.mi].lat} ms.</div>
      <div class="tablewrap"><table><tr><th>Mark</th><th>Teacher</th><th>${esc(vName)}</th></tr>${rows || '<tr><td colspan="3"><span class="pill good">clean take, no marks</span></td></tr>'}</table></div>`;
  }
  function render() {
    S[vName] = S[vName] || scoreAll(vName); const sc = S[vName];
    const cell = (c) => `<div class="mono">${c.planted - c.missed}/${c.planted} caught</div><div class="small">${c.missed ? `<span class="pill bad">${c.missed} missed</span>` : '<span class="pill good">0 missed</span>'} ${c.fa ? `<span class="pill warn">${c.fa} false</span>` : '<span class="pill good">0 false</span>'}</div>`;
    document.getElementById("am-grid").innerHTML = `<table><tr><th>Piano \\ microphone</th>${MICS.map((m) => `<th>${esc(m.name)}</th>`).join("")}</tr>${PIANOS.map((pn, pi) => `<tr><td>${esc(pn.name)}</td>${MICS.map((_, mi) => `<td>${cell(sc.cells[pi][mi])}</td>`).join("")}</tr>`).join("")}</table>`;
    const both = Object.keys(VERSIONS).map((v) => (S[v] = S[v] || scoreAll(v)));
    document.getElementById("am-sum").innerHTML = `<table><tr><th></th>${Object.keys(VERSIONS).map((v) => `<th>${esc(v)}</th>`).join("")}</tr>
      <tr><td>Mistakes caught</td>${both.map((s) => `<td class="mono">${s.tot.planted - s.tot.missed} / ${s.tot.planted}</td>`).join("")}</tr>
      <tr><td>False alarms (all 36 takes)</td>${both.map((s) => `<td class="mono">${s.tot.fa}</td>`).join("")}</tr>
      <tr><td>Clean takes with at least one false alarm</td>${both.map((s) => `<td class="mono">${s.tot.cleanWithAlarm} / ${TAKES.filter((t) => !t.gold.length).length}</td>`).join("")}</tr>
      ${TYPES.concat(["missed note"]).map((t) => `<tr><td>${esc(t)}: caught / placed · false</td>${both.map((s) => { const b = s.byType[t] || { planted: 0, caught: 0, fa: 0 }; return `<td class="mono">${b.planted ? b.caught + " / " + b.planted : "-"} · ${b.fa}</td>`; }).join("")}</tr>`).join("")}</table>`;
    const pick = document.getElementById("am-pick");
    pick.innerHTML = TAKES.map((t, i) => { const r = sc.res[t.id]; return `<option value="${i}"${i === sel ? " selected" : ""}>${t.id} · ${esc(PIECES[t.piece].name)} · ${esc(PIANOS[t.pi].name)} · ${esc(MICS[t.mi].name)} · ${t.gold.length ? t.gold.length + " mistakes" : "clean"}${r.missed.length || r.fa.length ? ` · ${r.missed.length} missed, ${r.fa.length} false` : " · all right"}</option>`; }).join("");
    renderTake();
  }
  let ctx = null;
  function play() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = ctx || new AC(); const t0 = ctx.currentTime + 0.1;
    TAKES[sel].played.forEach((n) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.value = 440 * Math.pow(2, (n.midi - 69) / 12); const st = t0 + n.t / 1000, a = 0.12 * n.v / 90; g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(a, st + 0.01); g.gain.exponentialRampToValueAtTime(0.001, st + Math.max(0.3, n.len / 1000)); o.connect(g).connect(ctx.destination); o.start(st); o.stop(st + n.len / 1000 + 0.05); });
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("am-tabs");
    tabs.innerHTML = Object.keys(VERSIONS).map((v) => `<button data-v="${esc(v)}"${v === vName ? ' class="on"' : ""}>${esc(v)}</button>`).join("");
    tabs.onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; vName = b.dataset.v; tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); render(); };
    document.getElementById("am-pick").oninput = (ev) => { sel = +ev.target.value; renderTake(); };
    document.getElementById("am-play").onclick = play;
    render();
  });
})();
