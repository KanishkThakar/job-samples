/* Timeline test set (demo). Four labelled screen-recording sessions with the correct activity blocks, synthetic
   timelines from a cloud model and two local quantizations, and a scorer for time-weighted label accuracy, boundary
   F1 within a tolerance, short-block recall and processing speed. Sessions, model outputs and speeds are generated
   from a seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const LABELS = { Coding: "#2f5bea", "Code review": "#7d9cf5", Email: "#c08a2c", Chat: "#e0b45c", Meeting: "#a15fb0", Docs: "#5a9b78", Research: "#9ccbb0", Video: "#b3261e", Idle: "#c9c7bf" };
  const NEAR = { Coding: "Code review", "Code review": "Coding", Email: "Chat", Chat: "Email", Docs: "Research", Research: "Docs", Video: "Research", Meeting: "Chat", Idle: "Idle" };
  const SHORT = 180; // a block under 3 minutes counts as short
  const clock = (start, sec) => { const t = start + Math.round(sec); return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map((x) => String(x).padStart(2, "0")).join(":"); };
  const parseClock = (s) => { const m = String(s).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (!m) throw new Error(`"${s}" is not a time like 09:41:30`); return +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0); };

  // ---- Labelled sessions ----
  const SESS = [["Mon morning", 9 * 3600, 75], ["Mon late morning", 11.5 * 3600, 60], ["Tue afternoon", 14 * 3600, 90], ["Wed evening", 16.5 * 3600, 45]].map(([name, start, mins], si) => {
    const r = rng(500 + si), names = Object.keys(LABELS), dur = mins * 60, blocks = []; let t = 0, prev = "";
    while (t < dur) {
      let lab; do lab = names[Math.floor(r() * names.length)]; while (lab === prev || (lab === "Meeting" && r() < 0.5));
      let d = r() < 0.3 ? 40 + 130 * r() : 240 + 1080 * r();
      if (t + d > dur - 30) d = dur - t;
      blocks.push({ s: Math.round(t), e: Math.round(t + d), label: lab }); t += d; prev = lab;
    }
    blocks[blocks.length - 1].e = dur;
    return { name, start, dur, blocks };
  });

  // ---- Synthetic model outputs: absorb short blocks, jitter boundaries, confuse similar labels, split long blocks ----
  const MODELS = [
    { name: "Cloud model", where: "cloud", jitter: 18, absorb: 50, confuse: 0.05, split: 0.0, minPerHour: 1.4, seed: 11 },
    { name: "Local model, 8-bit", where: "on device", jitter: 32, absorb: 75, confuse: 0.04, split: 0.08, minPerHour: 7.9, seed: 14 },
    { name: "Local model, 4-bit", where: "on device", jitter: 55, absorb: 130, confuse: 0.1, split: 0.15, minPerHour: 4.6, seed: 13 },
  ];
  function simulate(m, sess, si) {
    const r = rng(m.seed * 100 + si); let out = [];
    for (const b of sess.blocks) { if (b.e - b.s < m.absorb && out.length) out[out.length - 1].e = b.e; else out.push({ ...b }); }
    for (let i = 1; i < out.length; i++) { const lo = out[i - 1].s + 10, hi = out[i].e - 10; const x = Math.max(lo, Math.min(hi, out[i].s + gauss(r) * m.jitter)); out[i].s = Math.round(x); out[i - 1].e = Math.round(x); }
    out = out.flatMap((b) => { const lab = r() < m.confuse ? NEAR[b.label] : b.label; if (b.e - b.s > 900 && r() < m.split) { const c = Math.round(b.s + (0.3 + 0.4 * r()) * (b.e - b.s)); return [{ s: b.s, e: c, label: lab }, { s: c, e: b.e, label: lab }]; } return [{ ...b, label: lab }]; });
    return out;
  }
  const OUT = MODELS.map((m) => SESS.map((s, si) => simulate(m, s, si)));

  // ---- Scoring ----
  function perSecond(blocks, dur) { const a = new Array(dur).fill(""); for (const b of blocks) for (let t = Math.max(0, b.s); t < Math.min(dur, b.e); t++) a[t] = b.label; return a; }
  function scoreSession(sess, pred, tol) {
    const g = perSecond(sess.blocks, sess.dur), p = perSecond(pred, sess.dur);
    let right = 0; for (let t = 0; t < sess.dur; t++) if (g[t] === p[t]) right++;
    const gb = sess.blocks.slice(1).map((b) => b.s), pb = pred.slice(1).map((b) => b.s).filter((x) => x > 0 && x < sess.dur);
    const pairs = []; gb.forEach((x, i) => pb.forEach((y, j) => { if (Math.abs(x - y) <= tol) pairs.push([Math.abs(x - y), i, j]); }));
    pairs.sort((a, b) => a[0] - b[0]); const ug = new Set(), up = new Set(); const errs = [];
    for (const [d, i, j] of pairs) if (!ug.has(i) && !up.has(j)) { ug.add(i); up.add(j); errs.push(d); }
    const shorts = sess.blocks.filter((b) => b.e - b.s < SHORT); const found = shorts.filter((b) => { let k = 0; for (let t = b.s; t < b.e; t++) if (p[t] === b.label) k++; return k >= (b.e - b.s) / 2; }).length;
    return { right, dur: sess.dur, tp: ug.size, ng: gb.length, np: pb.length, errSum: errs.reduce((a, b) => a + b, 0), shorts: shorts.length, found };
  }
  function total(rows) {
    const S = rows.reduce((a, x) => { for (const k in x) a[k] = (a[k] || 0) + x[k]; return a; }, {});
    const prec = S.np ? S.tp / S.np : 0, rec = S.ng ? S.tp / S.ng : 0;
    return { acc: S.right / S.dur, f1: prec + rec ? (2 * prec * rec) / (prec + rec) : 0, prec, rec, mae: S.tp ? S.errSum / S.tp : NaN, shorts: S.shorts, found: S.found };
  }

  // ---- Drawing ----
  function lane(blocks, dur, y, W, L, h) { return blocks.map((b) => `<rect x="${(L + (b.s / dur) * (W - L)).toFixed(1)}" y="${y}" width="${Math.max(0.6, ((b.e - b.s) / dur) * (W - L) - 0.6).toFixed(1)}" height="${h}" fill="${LABELS[b.label] || "#999"}"><title>${esc(b.label)} ${b.s}s to ${b.e}s</title></rect>`).join(""); }
  function chart(sess, rows) {
    const W = 760, L = 150, h = 22, gap = 12, H = rows.length * (h + gap) + 26;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Activity timelines for the session">`;
    rows.forEach(([name, blocks], i) => { const y = i * (h + gap); s += `<text x="0" y="${y + 15}" font-size="12" fill="#17181c"${i ? "" : ' font-weight="700"'}>${esc(name)}</text>` + lane(blocks, sess.dur, y, W, L, h); });
    for (let m = 0; m <= sess.dur / 60; m += 15) { const x = L + ((m * 60) / sess.dur) * (W - L); s += `<line x1="${x}" x2="${x}" y1="0" y2="${H - 22}" stroke="#17181c" stroke-opacity=".12"/><text x="${x}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#5d6170">${clock(sess.start, m * 60).slice(0, 5)}</text>`; }
    return s + "</svg>";
  }
  const legend = () => `<div class="row small" style="gap:12px;margin-top:6px">${Object.entries(LABELS).map(([n, c]) => `<span><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${c};vertical-align:-1px"></span> ${n}</span>`).join("")}</div>`;
  const toJson = (blocks, start) => JSON.stringify(blocks.map((b) => ({ start: clock(start, b.s), end: clock(start, b.e), label: b.label })), null, 1);
  const fromJson = (txt, start) => { const a = JSON.parse(txt); if (!Array.isArray(a)) throw new Error("expected a JSON array of {start, end, label}"); return a.map((b) => { if (!LABELS[b.label]) throw new Error(`unknown label "${b.label}"; use one of ${Object.keys(LABELS).join(", ")}`); return { s: parseClock(b.start) - start, e: parseClock(b.end) - start, label: b.label }; }).sort((x, y) => x.s - y.s); };
  const pc = (x) => (100 * x).toFixed(1) + "%";

  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("df-sess"), tol = document.getElementById("df-tol"), ta = document.getElementById("df-ta"), msg = document.getElementById("df-msg");
    sel.innerHTML = SESS.map((s, i) => `<option value="${i}">${esc(s.name)} · ${clock(s.start, 0).slice(0, 5)} to ${clock(s.start, s.dur).slice(0, 5)} · ${s.blocks.length} blocks</option>`).join(""); sel.value = "0";
    let mine = null;
    const render = () => {
      const si = +sel.value || 0, sess = SESS[si], tl = +tol.value || 60; document.getElementById("df-tol-v").textContent = tl;
      const rows = [["Labelled (correct)", sess.blocks], ...MODELS.map((m, mi) => [m.name, OUT[mi][si]])]; if (mine) rows.push(["Your model", mine]);
      document.getElementById("df-chart").innerHTML = chart(sess, rows) + legend();
      const sessRows = rows.slice(1).map(([n, b]) => [n, total([scoreSession(sess, b, tl)])]);
      const all = MODELS.map((m, mi) => [m, total(SESS.map((s, i) => scoreSession(s, OUT[mi][i], tl)))]);
      const cloud = all[0][1];
      document.getElementById("df-sess-table").innerHTML = `<div class="tablewrap"><table><tr><th>This session</th><th>Label accuracy (time)</th><th>Boundary F1 ±${tl}s</th><th>Mean boundary error</th><th>Short blocks found</th></tr>${sessRows.map(([n, t]) => `<tr><td>${esc(n)}</td><td class="mono">${pc(t.acc)}</td><td class="mono">${t.f1.toFixed(2)}</td><td class="mono">${isNaN(t.mae) ? "–" : t.mae.toFixed(0) + " s"}</td><td class="mono">${t.found}/${t.shorts}</td></tr>`).join("")}</table></div>`;
      document.getElementById("df-all").innerHTML = `<div class="tablewrap"><table><tr><th>All ${SESS.length} sessions (${SESS.reduce((a, s) => a + s.dur, 0) / 60} min)</th><th>Runs</th><th>Label accuracy (time)</th><th>Boundary F1 ±${tl}s</th><th>Mean boundary error</th><th>Short blocks found</th><th>Processing min per recorded hour</th></tr>${all.map(([m, t]) => `<tr><td>${esc(m.name)}</td><td class="small">${m.where}</td><td class="mono">${pc(t.acc)} ${m.where === "cloud" ? "" : `<span class="pill ${cloud.acc - t.acc > 0.05 ? "bad" : "warn"}">${((t.acc - cloud.acc) * 100).toFixed(1)} pts</span>`}</td><td class="mono">${t.f1.toFixed(2)}</td><td class="mono">${t.mae.toFixed(0)} s</td><td class="mono">${t.found}/${t.shorts}</td><td class="mono">${m.minPerHour.toFixed(1)}</td></tr>`).join("")}</table></div>
        <p class="note small">Points are the gap in label accuracy to the cloud model. A local model more than 5 points behind is marked red.</p>`;
    };
    const loadMine = () => { try { mine = fromJson(ta.value, SESS[+sel.value || 0].start); msg.textContent = `Scored ${mine.length} blocks as “Your model”.`; } catch (e) { mine = null; msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; } render(); };
    sel.onchange = () => { mine = null; ta.value = toJson(OUT[2][+sel.value || 0], SESS[+sel.value || 0].start); msg.textContent = ""; render(); };
    tol.oninput = render;
    document.getElementById("df-go").onclick = loadMine;
    ta.value = toJson(OUT[2][0], SESS[0].start);
    render();
  });
})();
