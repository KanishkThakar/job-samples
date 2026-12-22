/* Command and tuning regression test suite (demo). Seven scripted typing sessions in a small invented command
   language (tempo, edo, root, seq, hold, release), with hard cases planted on purpose: a pattern change typed
   mid-bar, a retune while a note is held, a very fast tempo, malformed commands typed in a hurry, a 64-bar session
   and plain patterns. The expected pitches and timings come from the reference rules; each build renders every
   session with its own scheduler rules and the tool reports which note moved, by how many cents or milliseconds.
   The command language is invented for this demo and is not Auwen's syntax.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const DEF = { tempo: 120, edo: 12, root: 220 };
  const SESSIONS = [
    { id: "S1", name: "Plain 12-EDO arpeggio", tag: "plain", bars: 2, cmds: [[0, "tempo 120"], [0, "edo 12"], [0, "root 220"], [0, "seq 0 4 7 12"]] },
    { id: "S2", name: "Pattern changed mid-bar", tag: "change mid-bar", bars: 3, cmds: [[0, "tempo 100"], [0, "edo 19"], [0, "root 220"], [0, "seq 0 5 11 19"], [1500, "seq 0 3 8 14"]] },
    { id: "S3", name: "Retune over a held note", tag: "retune while held", bars: 4, cmds: [[0, "tempo 96"], [0, "edo 12"], [0, "root 220"], [0, "seq 0 7"], [0, "hold 4"], [5000, "edo 31"]] },
    { id: "S4", name: "Very fast tempo", tag: "extreme tempo", bars: 2, cmds: [[0, "tempo 480"], [0, "edo 12"], [0, "root 220"], [0, "seq 0 2 4 5 7 9 11 12"]] },
    { id: "S5", name: "Typos sent in a hurry", tag: "malformed commands", bars: 2, cmds: [[0, "tempo 125"], [0, "edo 22"], [0, "root 196"], [0, "seq 0 4 9 13"], [700, "tempo fast"], [1300, "sqe 0 1"]] },
    { id: "S6", name: "64-bar session in 17-EDO", tag: "long session", bars: 64, cmds: [[0, "tempo 140"], [0, "edo 17"], [0, "root 220"], [0, "seq 0 3 6 10"]] },
    { id: "S7", name: "Plain 31-EDO pattern", tag: "plain", bars: 2, cmds: [[0, "tempo 75"], [0, "edo 31"], [0, "root 260"], [0, "seq 0 10 18 31"]] }
  ];
  const OPTIONS = {
    quant: [["bar", "commands wait for the next bar"], ["beat", "commands apply on the next beat"]],
    held: [["keep", "held notes keep the pitch they started with"], ["retune", "held notes follow a new tuning"]],
    clamp: [["exact", "exact beat length at any tempo"], ["c200", "never schedule beats closer than 200 ms"]],
    bad: [["ignore", "ignore a malformed command"], ["reset", "reset tempo and tuning after a malformed command"]],
    clock: [["exact", "step times from the exact beat length"], ["round", "round each beat to a whole ms"]]
  };
  const LABEL = { quant: "Command timing", held: "Held notes", clamp: "Fast tempos", bad: "Malformed input", clock: "Clock" };
  const REF = { quant: "bar", held: "keep", clamp: "exact", bad: "ignore", clock: "exact" };
  const RELEASES = {
    "Release A": { quant: "beat", held: "keep", clamp: "exact", bad: "reset", clock: "round" },
    "Release B": { quant: "bar", held: "retune", clamp: "c200", bad: "ignore", clock: "exact" }
  };
  const custom = Object.assign({}, REF);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function parse(line) {
    const p = line.trim().split(/\s+/), cmd = p[0], a = p.slice(1);
    const num = (s) => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN);
    const int = (s) => Number.isInteger(num(s));
    if (cmd === "tempo" && a.length === 1 && num(a[0]) >= 20 && num(a[0]) <= 999) return { k: "tempo", v: num(a[0]) };
    if (cmd === "edo" && a.length === 1 && int(a[0]) && num(a[0]) >= 5 && num(a[0]) <= 72) return { k: "edo", v: num(a[0]) };
    if (cmd === "root" && a.length === 1 && num(a[0]) >= 20 && num(a[0]) <= 2000) return { k: "root", v: num(a[0]) };
    if (cmd === "seq" && a.length >= 1 && a.every(int)) return { k: "seq", v: a.map(Number) };
    if (cmd === "hold" && a.length === 1 && int(a[0])) return { k: "hold", v: num(a[0]) };
    if (cmd === "release" && !a.length) return { k: "release" };
    return null;
  }
  function render(s, o) {
    const st = Object.assign({ seq: [], held: null }, DEF), ev = [];
    const pend = s.cmds.map(([t, text]) => ({ t, text, c: parse(text), done: false }));
    const freq = (d) => st.root * Math.pow(2, d / st.edo);
    let time = 0;
    for (let i = 0; i < s.bars * 4; i++) {
      const barStart = i % 4 === 0;
      for (const p of pend) {
        if (p.done || p.t > time + 1e-9 || (o.quant === "bar" && !barStart)) continue;
        p.done = true;
        const c = p.c;
        if (!c) { if (o.bad === "reset") Object.assign(st, DEF); continue; }
        if (c.k === "seq") st.seq = c.v;
        else if (c.k === "hold") { st.held = { deg: c.v, f: freq(c.v), step: i }; ev.push({ kind: "hold", step: i, t: time, f: st.held.f }); }
        else if (c.k === "release") st.held = null;
        else st[c.k] = c.v;
      }
      if (barStart && st.held && i > st.held.step) ev.push({ kind: "held", step: i, t: time, f: o.held === "keep" ? st.held.f : freq(st.held.deg) });
      if (st.seq.length) ev.push({ kind: "note", step: i, t: time, f: freq(st.seq[i % st.seq.length]) });
      let beat = 60000 / st.tempo;
      if (o.clamp === "c200") beat = Math.max(beat, 200);
      time += o.clock === "round" ? Math.round(beat) : beat;
    }
    return ev;
  }
  const TOL_C = 1, TOL_MS = 1;
  function compare(s, o) {
    const want = render(s, REF), got = render(s, o), key = (e) => e.kind + "|" + e.step;
    const gm = new Map(got.map((e) => [key(e), e])), wm = new Map(want.map((e) => [key(e), e]));
    const moved = [], missing = [], extra = [];
    want.forEach((w) => {
      const g = gm.get(key(w));
      if (!g) { missing.push(w); return; }
      const cents = 1200 * Math.log2(g.f / w.f), ms = g.t - w.t;
      if (Math.abs(cents) >= TOL_C || Math.abs(ms) >= TOL_MS) moved.push({ w, g, cents, ms });
    });
    got.forEach((g) => { if (!wm.has(key(g))) extra.push(g); });
    return { want, got, moved, missing, extra, pitch: moved.filter((m) => Math.abs(m.cents) >= TOL_C).length, timing: moved.filter((m) => Math.abs(m.ms) >= TOL_MS).length,
      maxC: moved.reduce((a, m) => Math.max(a, Math.abs(m.cents)), 0), maxMs: moved.reduce((a, m) => Math.max(a, Math.abs(m.ms)), 0) };
  }
  const runAll = (o) => SESSIONS.map((s) => { const r = compare(s, o); r.s = s; r.ok = !r.moved.length && !r.missing.length && !r.extra.length; return r; });
  const API = { SESSIONS, REF, RELEASES, parse, render, compare, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
  const sgn = (x) => (x > 0 ? "+" : "") + f1(x);
  const pos = (step) => "bar " + (Math.floor(step / 4) + 1) + " beat " + ((step % 4) + 1);
  let ver = "Release A", sel = "S1";
  function draw() {
    $("sxw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("sxw-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), ok = R.filter((r) => r.ok).length;
    const sum = (k) => R.reduce((a, r) => a + r[k], 0), miss = R.reduce((a, r) => a + r.missing.length + r.extra.length, 0), mx = (k) => R.reduce((a, r) => Math.max(a, r[k]), 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("sxw-stats").innerHTML = st("Sessions that render exactly", ok, ok === R.length ? "good" : "warn", "of " + R.length) +
      st("Notes moved in pitch", sum("pitch"), sum("pitch") ? "bad" : "good", "largest " + f1(mx("maxC")) + " cents") +
      st("Notes moved in time", sum("timing"), sum("timing") ? "bad" : "good", "largest " + f1(mx("maxMs")) + " ms") +
      st("Notes missing or extra", miss, miss ? "bad" : "good", "against the expected render");
    const A = runAll(RELEASES["Release A"]), failA = new Set(A.filter((r) => !r.ok).map((r) => r.s.id)), failR = new Set(R.filter((r) => !r.ok).map((r) => r.s.id));
    const fixed = [...failA].filter((k) => !failR.has(k)), broke = [...failR].filter((k) => !failA.has(k));
    $("sxw-reg").textContent = ver === "Release A" ? "Release A is the baseline build." : `Against Release A: ${fixed.length} session${fixed.length === 1 ? "" : "s"} fixed (${fixed.join(", ") || "none"}), ${broke.length} newly broken (${broke.join(", ") || "none"}).`;
    $("sxw-list").innerHTML = R.map((r) => `<button class="case ${r.ok ? "pass" : "fail"}" data-k="${r.s.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.s.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.s.id} ${esc(r.s.name)}</b><div class="meta">${esc(r.s.tag)}; ${r.want.length} expected events</div><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "renders exactly" : r.moved.length + " moved"}</span></button>`).join("");
    const r = R.find((x) => x.s.id === sel), rows = r.moved.slice(0, 12);
    $("sxw-detail").innerHTML = `<div class="label">${r.s.id} ${esc(r.s.name)}, ${r.s.bars} bars</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(r.s.cmds.map(([t, c]) => (t / 1000).toFixed(3) + " s  > " + c + (parse(c) ? "" : "   (malformed)")).join("\n"))}</pre>
      ${r.ok ? '<p class="note">Every expected note lands within 1 cent and 1 ms.</p>' : `<p class="small">${r.pitch} note${r.pitch === 1 ? "" : "s"} moved in pitch (largest ${f1(r.maxC)} cents), ${r.timing} moved in time (largest ${f1(r.maxMs)} ms), ${r.missing.length} missing, ${r.extra.length} extra.</p>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:560px"><thead><tr><th>Where</th><th>Event</th><th>Expected</th><th>This build</th><th>Cents</th><th>ms</th></tr></thead><tbody>${rows.map((m) => `<tr><td class="small">${pos(m.w.step)}</td><td class="small">${m.w.kind}</td><td class="small mono">${m.w.f.toFixed(2)} Hz at ${f1(m.w.t)} ms</td><td class="small mono">${m.g.f.toFixed(2)} Hz at ${f1(m.g.t)} ms</td><td class="small">${Math.abs(m.cents) >= TOL_C ? `<span class="pill bad">${sgn(m.cents)}</span>` : "0.0"}</td><td class="small">${Math.abs(m.ms) >= TOL_MS ? `<span class="pill bad">${sgn(m.ms)}</span>` : "0.0"}</td></tr>`).join("")}</tbody></table></div>
      ${r.moved.length > rows.length ? `<p class="small">and ${r.moved.length - rows.length} more moved events.</p>` : ""}`}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("sxw-custom").innerHTML = `<div class="label">Build your own scheduler</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sxw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sxw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; draw(); } };
    $("sxw-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); draw(); } };
    Object.keys(OPTIONS).forEach((k) => ($("sxw-c-" + k).onchange = () => { custom[k] = $("sxw-c-" + k).value; draw(); }));
    draw();
  });
})();
