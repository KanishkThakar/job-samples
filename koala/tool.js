/* Classroom sync checks (demo). A scripted 60 second lesson: one teacher drawing, clearing the board and moving a
   co-browsed page, one student given and then refused drawing rights, five simulated students on different
   connections. Two synthetic sync releases are simulated message by message, and a checker compares every student's
   board and page with the server's correct state: lost strokes, ghost strokes, permission violations, time on the wrong
   page and lag. Network numbers are invented; this simulates clients in one page rather than driving real browsers.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const END = 60000, UP = 40, GRANT = 20000, REVOKE = 40000, CLEAR = 35000;
  const STUDENTS = (slowLat, slowLoss) => [
    { id: "S1", note: "fibre", lat: 40, jit: 20, loss: 0 },
    { id: "S2", note: "home wifi, gets drawing rights", lat: 120, jit: 60, loss: 0.01 },
    { id: "S3", note: "school wifi", lat: 200, jit: 150, loss: 0.03 },
    { id: "S4", note: "mobile hotspot", lat: 350, jit: 250, loss: 0.05 },
    { id: "S5", note: "slow connection (sliders)", lat: slowLat, jit: Math.round(slowLat * 0.6), loss: slowLoss },
  ];
  const RELEASES = {
    A: { name: "Release A (synthetic)", how: "no sequence numbers or retransmit; clients apply messages as they arrive; the student's app checks its own drawing rights", retransmit: false, ordered: false, serverPerm: false },
    B: { name: "Release B (synthetic)", how: "sequence numbers and retransmit; clients apply in order; the server checks drawing rights; but “clear board” is sent on a fast path that skips the ordering", retransmit: true, ordered: true, serverPerm: true },
  };
  // Teacher's script, in server time. The burst of strokes just before the clear is the usual "scribble, then wipe".
  function script(seed) {
    const r = rng(seed), ops = [];
    for (let t = 500; t < END - 500; t += 800 + Math.floor(800 * r())) if (Math.abs(t - CLEAR) > 600) ops.push({ kind: "stroke", by: "T", t: t + UP });
    for (let k = 0; k < 5; k++) ops.push({ kind: "stroke", by: "T", t: CLEAR - 500 + 100 * k + UP });
    [[0, "/slides/1"], [10000, "/slides/2"], [30000, "/sim/pendulum"], [50000, "/slides/3"]].forEach(([t, url]) => ops.push({ kind: "nav", by: "T", t: t + UP, url }));
    ops.push({ kind: "perm", by: "T", t: GRANT + UP, to: "S2", allow: true }, { kind: "perm", by: "T", t: REVOKE + UP, to: "S2", allow: false }, { kind: "clear", by: "T", t: CLEAR + UP });
    return ops;
  }
  const allowed = (t) => t >= GRANT + UP && t < REVOKE + UP;  // the correct rule, judged at the server
  function deliver(r, n, t, retransmit) {
    let k = 0; const rto = 2 * (n.lat + n.jit) + 100;
    while (r() < n.loss) { if (!retransmit) return null; k++; if (k > 12) return null; }
    return t + k * rto + n.lat + Math.floor(n.jit * r());
  }
  function simulate(relKey, slowLat, slowLoss, seed) {
    const rel = RELEASES[relKey], r = rng(seed * 7 + (relKey === "A" ? 1 : 2)), net = STUDENTS(slowLat, slowLoss), s2 = net[1];
    const ops = script(seed);
    // S2 only draws while its own app thinks it has rights, i.e. between receiving the grant and receiving the revoke.
    const permArr = ops.filter((o) => o.kind === "perm").map((o) => ({ ...o, at: deliver(r, s2, o.t, rel.retransmit) }));
    const g = permArr[0].at, v = permArr[1].at;
    let violations = 0;
    for (let t = 16000; t <= 46000; t += 1500) {
      if (g === null || t < g || (v !== null && t >= v)) continue;
      const at = deliver(r, s2, t, rel.retransmit); if (at === null) continue;  // lost on the way up
      const ok = allowed(at); if (!ok && rel.serverPerm) continue;               // server rejects it
      if (!ok) violations++;
      ops.push({ kind: "stroke", by: "S2", t: at, legit: ok });
    }
    ops.sort((a, b) => a.t - b.t); ops.forEach((o, i) => { o.seq = i; if (o.kind === "stroke") o.id = (o.by === "T" ? "t" : "s") + i; });
    // Correct end state: strokes after the last clear that the rules allow, and the teacher's last page.
    const ref = new Set(ops.filter((o) => o.kind === "stroke" && o.t > CLEAR + UP && (o.by === "T" || o.legit)).map((o) => o.id));
    const navs = ops.filter((o) => o.kind === "nav"), refPage = (t) => { let p = navs[0].url; for (const n of navs) if (n.t <= t) p = n.url; return p; };
    const students = net.map((n) => {
      const arr = ops.map((o) => ({ o, at: deliver(r, n, o.t, rel.retransmit) })).filter((x) => x.at !== null).sort((a, b) => a.at - b.at);
      const board = new Set(), applied = [], pages = [[0, null]]; let next = 0; const buf = new Map(), done = new Set();
      const apply = (o, at) => { applied.push({ o, at }); if (o.kind === "stroke") board.add(o.id); else if (o.kind === "clear") board.clear(); else if (o.kind === "nav") pages.push([at, o.url]); };
      for (const { o, at } of arr) {
        if (!rel.ordered) { apply(o, at); continue; }
        if (o.kind === "clear") { apply(o, at); done.add(o.seq); }                 // fast path: skips the queue
        else buf.set(o.seq, o);
        while (buf.has(next) || done.has(next)) { if (buf.has(next)) apply(buf.get(next), at); buf.delete(next); next++; }
      }
      const got = [...board], lost = [...ref].filter((id) => !board.has(id)), ghost = got.filter((id) => !ref.has(id));
      const pageAt = (t) => { let p = null; for (const [pt, u] of pages) if (pt <= t) p = u; return p; };
      let wrong = 0; for (let t = 1000; t < END; t += 100) { const p = pageAt(t); if (p !== refPage(t) && p !== refPage(t - 1000)) wrong += 0.1; }
      const lags = applied.filter((x) => x.o.kind === "stroke" || x.o.kind === "nav").map((x) => ({ t: x.o.t, lag: x.at - x.o.t }));
      const sorted = lags.map((x) => x.lag).sort((a, b) => a - b), q = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
      const delivered = new Set(applied.map((x) => x.o.seq)), missed = ops.filter((o) => o.kind === "stroke" && !delivered.has(o.seq)).map((o) => o.t);
      return { n, lost: lost.length, ghost: ghost.length, endPage: pageAt(END), pageOk: pageAt(END) === refPage(END), wrong: +wrong.toFixed(1), p50: q(0.5), p95: q(0.95), lags, missed };
    });
    return { rel, ops, ref, violations, students, s2strokes: ops.filter((o) => o.by === "S2").length };
  }
  const color = { A: "#b3261e", B: "#2f5bea" };
  function chart(runs, idx) {
    const W = 860, H = 220, P = 36, maxLag = 3000, x = (t) => P + ((W - 2 * P) * t) / END, y = (l) => H - 24 - ((H - 50) * Math.min(l, maxLag)) / maxLag;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Lag per message"><g font-size="11" fill="#5d6170">`;
    [0, 1000, 2000, 3000].forEach((l) => (s += `<line x1="${P}" x2="${W - P}" y1="${y(l)}" y2="${y(l)}" stroke="#e3e1da"/><text x="2" y="${y(l) + 4}">${l / 1000}s</text>`));
    [[GRANT, "grant"], [CLEAR, "clear"], [REVOKE, "revoke"], [10000, "page"], [30000, "page"], [50000, "page"]].forEach(([t, l]) => (s += `<line x1="${x(t)}" x2="${x(t)}" y1="14" y2="${H - 24}" stroke="#c9c6bc" stroke-dasharray="3 3"/><text x="${x(t) + 3}" y="12">${l}</text>`));
    for (let t = 0; t <= END; t += 10000) s += `<text x="${x(t) - 6}" y="${H - 6}">${t / 1000}s</text>`;
    s += "</g>";
    Object.entries(runs).forEach(([k, run]) => { const st = run.students[idx];
      st.lags.forEach((p) => (s += `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.lag).toFixed(1)}" r="2.6" fill="${color[k]}" fill-opacity=".7"/>`));
      st.missed.forEach((t) => (s += `<text x="${x(t) - 4}" y="${y(maxLag) + 4}" fill="${color[k]}" font-size="12">×</text>`)); });
    return s + "</svg>";
  }
  function render() {
    const lat = +document.getElementById("ko-lat").value, loss = +document.getElementById("ko-loss").value / 100, seed = +document.getElementById("ko-seed").value || 1;
    document.getElementById("ko-lat-v").textContent = lat; document.getElementById("ko-loss-v").textContent = (loss * 100).toFixed(0);
    const runs = { A: simulate("A", lat, loss, seed), B: simulate("B", lat, loss, seed) };
    document.getElementById("ko-sum").innerHTML = Object.entries(runs).map(([k, run]) => { const S = run.students, desync = S.filter((s) => s.lost || s.ghost || !s.pageOk).length;
      return `<div class="card"><div class="label" style="color:${color[k]}">${run.rel.name}</div><div class="small note" style="margin-bottom:8px">${esc(run.rel.how)}</div>
        <div class="stat" style="color:${desync ? "var(--bad)" : "var(--good)"}">${desync}/5 <small>students out of sync at the end</small></div>
        <div class="small" style="margin-top:6px">Lost strokes ${S.reduce((a, s) => a + s.lost, 0)} · ghost strokes ${S.reduce((a, s) => a + s.ghost, 0)} · strokes accepted without rights ${run.violations} · worst p95 lag ${(Math.max(...S.map((s) => s.p95)) / 1000).toFixed(2)} s</div></div>`; }).join("");
    document.getElementById("ko-table").innerHTML = `<table><tr><th>Student</th>${Object.keys(runs).map((k) => `<th colspan="2" style="color:${color[k]}">Release ${k}</th>`).join("")}</tr>${runs.A.students.map((_, i) => `<tr><td><b>${runs.A.students[i].n.id}</b> <span class="note small">${esc(runs.A.students[i].n.note)} · ${runs.A.students[i].n.lat} ms, ${(runs.A.students[i].n.loss * 100).toFixed(0)}% loss</span></td>${Object.values(runs).map((run) => { const s = run.students[i], flags = [s.lost ? `<span class="pill bad">${s.lost} lost</span>` : "", s.ghost ? `<span class="pill bad">${s.ghost} ghost</span>` : "", s.pageOk ? "" : `<span class="pill bad">ends on ${esc(s.endPage)}</span>`, s.p95 > 1000 ? '<span class="pill warn">lag</span>' : ""].filter(Boolean).join(" ") || '<span class="pill good">in sync</span>';
      return `<td>${flags}</td><td class="small mono">p50 ${s.p50} ms · p95 ${s.p95} ms<br>wrong page ${s.wrong} s</td>`; }).join("")}</tr>`).join("")}</table>`;
    const idx = +document.getElementById("ko-who").value;
    document.getElementById("ko-chart").innerHTML = chart(runs, idx) + `<div class="small note">Each dot is one stroke or page change reaching ${runs.A.students[idx].n.id}: how long after the server had it. <span style="color:${color.A}">Red: release A</span>, <span style="color:${color.B}">blue: release B</span>; × marks a stroke that never arrived. Lag above 3 s is drawn at 3 s.</div>`;
    document.getElementById("ko-ref").textContent = `Correct end state for seed ${seed}: page /slides/3, and the strokes drawn after the clear by the teacher and by S2 while it had rights (${runs.A.ref.size} with release A, ${runs.B.ref.size} with release B, since each run has its own network luck).`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ko-who").innerHTML = STUDENTS(600, 0.08).map((s, i) => `<option value="${i}"${i === 4 ? " selected" : ""}>${s.id}: ${esc(s.note)}</option>`).join("");
    ["ko-lat", "ko-loss", "ko-seed", "ko-who"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
