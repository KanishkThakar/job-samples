/* OEE calculation test set (demo). Synthetic machine-state, part-count and reject logs for four machines at two
   invented plants, with faults planted on purpose (counter reset, signed 16-bit wrap, clock drift, micro-stops,
   a changeover logged as a breakdown, repeated messages after a reconnect). Each shift's availability, performance
   and quality is worked out from the generator's ground truth, then every flow version is run on the raw log and
   checked against it. Every name and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const SHIFT = 28800, PRE = 1200, POST = 1200, MICRO = 120, MOD = 65536;
  const MACHINES = {
    "zm-cnc1": { plant: "Zellmoor", name: "CNC-1", line: "line1", ideal: 45, poll: 60, counter: "16-bit unsigned" },
    "zm-cnc2": { plant: "Zellmoor", name: "CNC-2", line: "line1", ideal: 45, poll: 60, counter: "16-bit unsigned" },
    "qs-press1": { plant: "Quistrow", name: "PRESS-1", line: "line2", ideal: 6, poll: 300, counter: "16-bit signed", signed: true },
    "qs-cnc3": { plant: "Quistrow", name: "CNC-3", line: "line1", ideal: 45, poll: 60, counter: "16-bit unsigned" },
  };
  const PLANTS = ["Zellmoor", "Quistrow"];
  const FAULTS = {
    clean: ["Clean shift", "Control case: nothing planted, every sensible flow should get it right."],
    reset: ["Counter reset mid-shift", "An operator resets the PLC part counter 3 h 12 min into the shift. Reading the drop as a 16-bit wrap adds tens of thousands of parts that were never made."],
    micro: ["24 micro-stops", "Stops under 2 minutes belong to performance (small stops), not availability. Counting them as downtime moves points from P to A; OEE itself does not change."],
    dupes: ["Repeats after a reconnect", "The link drops for 8 minutes, 5 hours into the shift. On reconnect the device re-sends the last 2 hours of messages with the same sequence numbers, so every reject in that window arrives twice."],
    co_ok: ["Changeover, logged correctly", "Control case: an 18-minute job change logged with reason ‘changeover’."],
    co_bad: ["Changeover logged as breakdown", "The same 18-minute job change, but the reason code defaults to ‘breakdown’. The job message inside the stop shows what it was."],
    wrap: ["Signed counter wraps", "PRESS-1 keeps its count in a signed 16-bit register polled every 5 minutes, so it jumps from 32,767 to -32,768 at about 08:44. Treating that drop as a reset quietly loses one poll of parts."],
    drift: ["Device clock 4 min 10 s ahead", "CNC-3's clock is 250 s ahead of the line clock (the sync message shows it), and a breakdown runs across the shift start. Uncorrected timestamps move downtime and output across the shift boundary."],
    longstop: ["40-minute breakdown", "Control case: a long, real breakdown with no job change. It must stay unplanned downtime."],
  };
  const SHIFTS = [
    { id: "S01", m: "zm-cnc1", day: "Mon", late: 0, f: ["clean"], seed: 101 },
    { id: "S02", m: "zm-cnc1", day: "Mon", late: 1, f: ["reset"], seed: 102 },
    { id: "S03", m: "zm-cnc2", day: "Mon", late: 0, f: ["micro"], seed: 103 },
    { id: "S04", m: "zm-cnc2", day: "Mon", late: 1, f: ["dupes"], seed: 104 },
    { id: "S05", m: "zm-cnc1", day: "Tue", late: 0, f: ["co_ok"], seed: 105 },
    { id: "S06", m: "zm-cnc2", day: "Tue", late: 0, f: ["longstop"], seed: 106 },
    { id: "S07", m: "qs-press1", day: "Mon", late: 0, f: ["wrap"], seed: 107 },
    { id: "S08", m: "qs-press1", day: "Mon", late: 1, f: ["clean"], seed: 108 },
    { id: "S09", m: "qs-cnc3", day: "Mon", late: 0, f: ["drift"], seed: 109 },
    { id: "S10", m: "qs-cnc3", day: "Mon", late: 1, f: ["co_bad"], seed: 110 },
    { id: "S11", m: "qs-press1", day: "Tue", late: 0, f: ["dupes", "micro"], seed: 111 },
    { id: "S12", m: "qs-cnc3", day: "Tue", late: 0, f: ["clean"], seed: 112 },
  ];

  // ---------- generator: true timeline -> raw message log + hand-worked answer ----------
  function gen(spec) {
    const M = MACHINES[spec.m], r = rng(spec.seed), has = (k) => spec.f.includes(k);
    const cycle = M.ideal * (1.04 + 0.08 * r());
    const qRate = has("dupes") ? 0.06 : 0.015 + 0.02 * r();
    const stops = [{ t0: 14400, dur: 1800, kind: "break", logged: "BREAK" }];
    const free = (t0, dur) => t0 >= -PRE + 60 && t0 + dur <= SHIFT + POST - 60 && stops.every((s) => t0 + dur + 120 <= s.t0 || t0 >= s.t0 + s.dur + 120);
    const place = (dur, lo, hi, kind, reason) => { for (let k = 0; k < 800; k++) { const t0 = Math.round(lo + (hi - lo) * r()); if (free(t0, dur)) { stops.push({ t0, dur, kind, reason }); return; } } };
    let offset = 0, C0 = Math.round(2000 + 18000 * r()), resetAt = null, td = null;
    if (has("drift")) { offset = 250; stops.push({ t0: -900, dur: 1080, kind: "stop", reason: "breakdown" }); }
    if (has("co_ok") || has("co_bad")) stops.push({ t0: 9000, dur: 1080, kind: "changeover", reason: has("co_ok") ? "changeover" : "breakdown" });
    if (has("longstop")) place(2400, 3600, 24000, "stop", "breakdown");
    if (has("wrap")) C0 = 32767 - 1650;
    if (has("reset")) resetAt = 11520 + 5;
    if (has("dupes")) td = 18000;
    const nb = 1 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < nb; i++) place(Math.round(360 + 840 * r()), 1800, 26000, "stop", "breakdown");
    if (has("micro")) for (let i = 0; i < 24; i++) place(Math.round(35 + 75 * r()), 600, 28000, "micro", "none");
    stops.sort((a, b) => a.t0 - b.t0);
    const segs = []; let t = -PRE;
    for (const s of stops) { if (s.t0 > t) segs.push({ t0: t, t1: s.t0, kind: "run" }); segs.push({ t0: s.t0, t1: s.t0 + s.dur, kind: s.kind, reason: s.reason }); t = s.t0 + s.dur; }
    segs.push({ t0: t, t1: SHIFT + POST, kind: "run" });
    // part completions: a part needs `cycle` seconds of run time; the part in progress resumes after a stop
    const comps = []; let need = cycle * r();
    for (const s of segs) { if (s.kind !== "run") continue; let x = s.t0; while (x + need <= s.t1) { x += need; comps.push(+x.toFixed(1)); need = cycle; } need -= s.t1 - x; }
    const n = (tt) => { let lo = 0, hi = comps.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (comps[mid] <= tt) lo = mid + 1; else hi = mid; } return lo; };
    const raw = (tt) => (resetAt !== null && tt >= resetAt ? n(tt) - n(resetAt) : C0 + n(tt));
    const reg = (v) => (M.signed ? (((v + 32768) % MOD) + MOD) % MOD - 32768 : ((v % MOD) + MOD) % MOD);
    // messages in true time; ts is what the device stamps (its own clock)
    const ev = [{ t: -PRE, type: "sync", line_ts: -PRE }];
    for (const s of segs) ev.push({ t: s.t0, type: "state", state: s.kind === "run" ? "RUNNING" : s.kind === "break" ? "BREAK" : "STOPPED", ...(s.kind === "run" || s.kind === "break" ? {} : { reason: s.reason }) });
    for (let k = Math.ceil(-PRE / M.poll); k * M.poll <= SHIFT + POST; k++) ev.push({ t: k * M.poll, type: "count", v: reg(raw(k * M.poll)) });
    const rejT = [];
    for (const c of comps) if (r() < qRate) { const rt = +(c + 2).toFixed(1); rejT.push(rt); ev.push({ t: rt, type: "reject" }); }
    for (const s of segs) if (s.kind === "changeover") ev.push({ t: s.t0 + 30, type: "job", job: "J-9" + String(4100 + spec.seed).padStart(4, "0") });
    ev.sort((a, b) => a.t - b.t);
    ev.forEach((e, i) => { e.seq = 1 + i; e.ts = +(e.t + offset).toFixed(1); });
    let arrival = ev;
    if (td !== null) {
      const before = ev.filter((e) => e.t < td), held = ev.filter((e) => e.t >= td && e.t < td + 480), after = ev.filter((e) => e.t >= td + 480);
      const replay = ev.filter((e) => e.t >= td - 7200 && e.t < td).map((e) => ({ ...e, dup: true }));
      arrival = before.concat(replay, held, after);
    }
    const msgs = arrival.map(({ t, ...m }) => m);
    // hand-worked answer from the true timeline, using this test set's rules
    let planned = 0, down = 0, micro = 0;
    for (const s of segs) {
      const a = Math.max(0, s.t0), b = Math.min(SHIFT, s.t1); if (b <= a) continue;
      if (s.kind === "break" || s.kind === "changeover") planned += b - a;
      else if (s.kind === "stop") down += b - a;
      else if (s.kind === "micro") micro += b - a;
    }
    const total = n(SHIFT) - n(0), rejects = rejT.filter((x) => x > 0 && x <= SHIFT).length;
    const ppt = SHIFT - planned, run = ppt - down;
    const g = { ppt, run, down, micro, total, rejects, A: run / ppt, P: (M.ideal * total) / run, Q: (total - rejects) / total };
    g.OEE = g.A * g.P * g.Q;
    const truthCum = [];
    for (let k = 0; k * M.poll <= SHIFT; k++) truthCum.push([k * M.poll, n(k * M.poll) - n(0)]);
    return { ...spec, M, segs, msgs, gold: g, truthCum, resetAt, td, offset, cycle, wrapAt: comps[32767 - C0] };
  }

  // ---------- a flow version: computes A, P, Q from the raw log only ----------
  function flow(sh, o) {
    const M = sh.M; let ms = sh.msgs;
    if (o.dup === "drop") { const seen = new Set(); ms = ms.filter((m) => (seen.has(m.seq) ? false : (seen.add(m.seq), true))); }
    const sync = ms.find((m) => m.type === "sync");
    const off = o.clk === "sync" && sync ? sync.ts - sync.line_ts : 0;
    ms = ms.map((m) => ({ ...m, tt: m.ts - off })).sort((a, b) => a.tt - b.tt);
    const end = ms[ms.length - 1].tt;
    const st = []; for (const m of ms) if (m.type === "state") { const p = st[st.length - 1]; if (!p || p.state !== m.state || p.reason !== m.reason) st.push(m); }
    const jobs = ms.filter((m) => m.type === "job").map((m) => m.tt);
    const pieces = []; let planned = 0, down = 0;
    st.forEach((m, i) => {
      const t0 = m.tt, t1 = i + 1 < st.length ? st[i + 1].tt : end; let cls;
      if (m.state === "RUNNING") cls = "run";
      else if (m.state === "BREAK") cls = "planned";
      else if (t1 - t0 < o.mic) cls = "micro";
      else if (m.reason === "changeover" || (o.co === "job" && jobs.some((j) => j >= t0 && j <= t1))) cls = "planned";
      else cls = "down";
      const a = Math.max(0, t0), b = Math.min(SHIFT, t1); if (b <= a) return;
      pieces.push({ a, b, cls }); if (cls === "planned") planned += b - a; if (cls === "down") down += b - a;
    });
    const cs = ms.filter((m) => m.type === "count");
    let bi = -1, ei = -1; cs.forEach((m, i) => { if (m.tt <= 0) bi = i; if (m.tt <= SHIFT) ei = i; });
    let total = 0; const cum = [[Math.max(0, cs[bi].tt), 0]];
    for (let i = bi + 1; i <= ei; i++) {
      const p = cs[i - 1].v, v = cs[i].v, d = v - p; let inc;
      if (d >= 0) inc = d; else if (o.cnt === "wrap") inc = d + MOD; else if (o.cnt === "reset") inc = Math.max(v, 0); else inc = p - v > MOD / 2 ? d + MOD : Math.max(v, 0);
      total += inc; cum.push([cs[i].tt, total]);
    }
    const rejects = ms.filter((m) => m.type === "reject" && m.tt > 0 && m.tt <= SHIFT).length;
    const ppt = SHIFT - planned, run = ppt - down;
    const A = run / ppt, P = (M.ideal * total) / run, Q = total ? (total - rejects) / total : 0;
    return { ppt, run, down, total, rejects, A, P, Q, OEE: A * P * Q, pieces, cum };
  }

  const VERSIONS = {
    "Flow v1 (built at Zellmoor)": { cnt: "wrap", clk: "device", mic: 0, co: "reason", dup: "keep" },
    "Flow v2 (Zellmoor fixes)": { cnt: "reset", clk: "device", mic: MICRO, co: "reason", dup: "drop" },
  };
  const V1 = Object.keys(VERSIONS)[0];

  function score(res, tol, list) {
    return (list || SH).map((sh) => {
      const g = sh.gold, f = res[sh.id];
      if (!f || [f.A, f.P, f.Q].some((x) => typeof x !== "number" || !isFinite(x))) return { sh, f: null, pass: false, bad: ["missing or not a number"] };
      const d = { A: 100 * (f.A - g.A), P: 100 * (f.P - g.P), Q: 100 * (f.Q - g.Q), OEE: 100 * (f.A * f.P * f.Q - g.OEE) };
      const bad = ["A", "P", "Q"].filter((k) => Math.abs(d[k]) > tol);
      return { sh, f, d, pass: !bad.length, bad };
    });
  }

  // ---------- rendering ----------
  const pc = (x) => (100 * x).toFixed(1);
  const sg = (x) => (Math.abs(x) < 0.05 ? "0.0" : (x > 0 ? "+" : "") + x.toFixed(1));
  const clock = (sh, t) => { const s = ((sh.late ? 14 : 6) * 3600 + Math.round(t) + 86400) % 86400; return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  const topic = (sh, m) => `${sh.M.plant.toLowerCase()}/${sh.M.line}/${sh.M.name.toLowerCase()}/${m.type}`;
  const COL = { run: "#5a9b78", micro: "#c08a2c", down: "#b3261e", planned: "#8b93a7" };

  function chart(sh, f) {
    const W = 900, L = 120, R = 14, x = (t) => L + (Math.max(0, Math.min(SHIFT, t)) / SHIFT) * (W - L - R);
    const truthPieces = sh.segs.map((s) => ({ a: Math.max(0, s.t0), b: Math.min(SHIFT, s.t1), cls: s.kind === "run" ? "run" : s.kind === "micro" ? "micro" : s.kind === "stop" ? "down" : "planned" })).filter((p) => p.b > p.a);
    const band = (ps, y, lab) => `<text x="${L - 8}" y="${y + 13}" font-size="11.5" text-anchor="end" fill="#5d6170">${lab}</text>` + ps.map((p) => `<rect x="${x(p.a).toFixed(1)}" y="${y}" width="${Math.max(0.8, x(p.b) - x(p.a)).toFixed(1)}" height="18" fill="${COL[p.cls]}"/>`).join("");
    const top = 64, Ht = 250, base = Ht - 26;
    const tmax = sh.truthCum[sh.truthCum.length - 1][1] || 1;
    const fmax = f ? Math.max(...f.cum.map((c) => c[1])) : 0, fmin = f ? Math.min(...f.cum.map((c) => c[1])) : 0;
    const ymax = Math.max(tmax * 1.12, Math.min(fmax, tmax * 1.6)), ymin = Math.min(0, Math.max(fmin, -tmax * 0.3));
    const y = (v) => top + (1 - (Math.max(ymin, Math.min(ymax, v)) - ymin) / (ymax - ymin)) * (base - top);
    const line = (pts, c, w, dash) => `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ' stroke-dasharray="5 4"' : ""}/>`;
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Machine states and parts counted for ${sh.id}">`;
    s += band(truthPieces, 6, "Worked answer") + (f ? band(f.pieces, 30, "This flow") : "");
    for (let h = 0; h <= 8; h++) s += `<line x1="${x(h * 3600)}" x2="${x(h * 3600)}" y1="${top}" y2="${base}" stroke="#ecebe5"/><text x="${x(h * 3600)}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${clock(sh, h * 3600).slice(0, 5)}</text>`;
    s += `<text x="${L - 8}" y="${top + 10}" font-size="11.5" text-anchor="end" fill="#5d6170">Parts counted</text><text x="${L - 8}" y="${top + 24}" font-size="11" text-anchor="end" fill="#5d6170">since shift start</text>`;
    s += line(sh.truthCum, "#17181c", 2) + (f ? line(f.cum, "#2f5bea", 2, true) : "");
    if (f && (fmax > ymax || fmin < ymin)) s += `<text x="${W - R}" y="${top + 12}" font-size="11.5" text-anchor="end" fill="#b3261e">flow line leaves the chart: it reaches ${(fmax > ymax ? fmax : fmin).toLocaleString("en-US")} parts</text>`;
    s += `<text x="${L - 8}" y="${y(tmax) + 4}" font-size="11" text-anchor="end" fill="#17181c">${tmax.toLocaleString("en-US")}</text>`;
    s += "</svg>";
    const key = [["run", "Running"], ["micro", "Small stop (under 2 min)"], ["down", "Unplanned downtime"], ["planned", "Planned (break, changeover)"]].map(([k, l]) => `<span><span style="display:inline-block;width:11px;height:11px;background:${COL[k]};vertical-align:-1px"></span> ${l}</span>`).join("");
    return s + `<div class="row small" style="gap:14px">${key}<span><span style="display:inline-block;width:16px;height:2px;background:#17181c;vertical-align:middle"></span> worked answer</span>${f ? '<span><span style="display:inline-block;width:16px;border-top:2px dashed #2f5bea;vertical-align:middle"></span> this flow</span>' : ""}</div>`;
  }

  function excerpt(sh) {
    const ms = sh.msgs, f = sh.f; let idx = [];
    const near = (t, k) => { let best = 0; ms.forEach((m, i) => { if (Math.abs(m.ts - sh.offset - t) < Math.abs(ms[best].ts - sh.offset - t)) best = i; }); return [Math.max(0, best - k), best + k]; };
    const pick = (lo, hi, hl) => { for (let i = lo; i <= hi && i < ms.length; i++) idx.push([i, hl(ms[i])]); };
    if (f.includes("reset")) { const [a, b] = near(sh.resetAt, 4); pick(a, b, (m) => m.type === "count"); }
    else if (f.includes("wrap")) { const t = Math.ceil(sh.wrapAt / 300) * 300; ms.forEach((m, i) => { if (m.type === "count" && Math.abs(m.ts - t) <= 600) idx.push([i, Math.abs(m.ts - t) < 1]); }); }
    else if (f.includes("drift")) { ms.forEach((m, i) => { const t = m.ts - sh.offset; if (m.type === "sync" || (m.type === "state" && t < 300) || (m.type === "count" && t >= -300 && t <= 0)) idx.push([i, m.type === "sync" || (m.type === "count" && (t === -300 || t === 0))]); }); }
    else if (f.includes("co_bad") || f.includes("co_ok")) { const [a, b] = near(9000, 3); pick(a, b + 1, (m) => m.type === "job" || m.type === "state"); }
    else if (f.includes("dupes")) { const i0 = ms.findIndex((m) => m.dup), ir = ms.findIndex((m) => m.dup && m.type === "reject"), io = ms.findIndex((m) => !m.dup && m.seq === ms[ir].seq); idx.push([io, true], [-1]); pick(i0 - 2, i0 + 1, () => false); idx.push([-1], [ir, true]); }
    else if (f.includes("micro")) { const i0 = ms.findIndex((m) => m.type === "state" && m.reason === "none"); pick(i0 - 2, i0 + 4, (m) => m.type === "state"); }
    else { const [a, b] = near(0, 4); pick(a, b, () => false); }
    const show = (m) => { const o = { seq: m.seq, ts: m.ts }; if (m.type === "sync") o.line_ts = m.line_ts; if (m.state) o.state = m.state; if (m.reason) o.reason = m.reason; if (m.v !== undefined) o.value = m.v; if (m.job) o.job = m.job; return `${topic(sh, m)} ${JSON.stringify(o)}`; };
    return idx.map(([i, hl]) => i < 0 ? '<div style="color:#8b93a7">…</div>' : `<div${hl ? ' style="background:#3a3320"' : ""}>${esc(show(ms[i]))}${ms[i].dup ? ' <span style="color:#e8b04a">repeat</span>' : ""}</div>`).join("");
  }

  let SH = [], mode = V1, sel = null, last = null;
  const $ = (id) => document.getElementById(id);
  const opts = () => ({ cnt: $("fwo-cnt").value, clk: $("fwo-clk").value, mic: +$("fwo-mic").value, co: $("fwo-co").value, dup: $("fwo-dup").value });
  const setOpts = (o) => { $("fwo-cnt").value = o.cnt; $("fwo-clk").value = o.clk; $("fwo-mic").value = String(o.mic); $("fwo-co").value = o.co; $("fwo-dup").value = o.dup; };
  const runAll = (o) => Object.fromEntries(SH.map((sh) => [sh.id, flow(sh, o)]));
  const asPaste = (res) => JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { availability: +pc(v.A), performance: +pc(v.P), quality: +pc(v.Q) }])), null, 1);

  function tabs() {
    $("fwo-tabs").innerHTML = Object.keys(VERSIONS).concat(["Custom settings", "Paste dashboard numbers"]).map((n) => `<button class="${n === mode ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("fwo-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (VERSIONS[mode]) setOpts(VERSIONS[mode]); if (mode === "Paste dashboard numbers") $("fwo-ta").value = asPaste(runAll(opts())); tabs(); render(); }));
    $("fwo-paste").style.display = mode === "Paste dashboard numbers" ? "" : "none";
    $("fwo-opts").style.display = mode === "Paste dashboard numbers" ? "none" : "";
  }

  function current() {
    if (mode !== "Paste dashboard numbers") return { res: runAll(opts()), flows: true };
    let j; try { j = JSON.parse($("fwo-ta").value); $("fwo-msg").textContent = ""; } catch (e) { $("fwo-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return null; }
    const num = (v) => (v === "" || v === null || v === undefined ? NaN : +v / 100);
    return { res: Object.fromEntries(Object.entries(j).map(([k, v]) => [k, { A: num(v && v.availability), P: num(v && v.performance), Q: num(v && v.quality) }])), flows: false };
  }

  function render() {
    const cur = current(); if (!cur) return;
    const tol = +$("fwo-tol").value; const rows = score(cur.res, tol); last = { rows, tol };
    const base = mode === V1 ? null : score(runAll(VERSIONS[V1]), tol);
    const pass = rows.filter((x) => x.pass).length;
    const byPlant = PLANTS.map((p) => { const rs = rows.filter((x) => x.sh.M.plant === p); return [p, rs.filter((x) => x.pass).length, rs.length]; });
    const badPlants = byPlant.filter((b) => b[1] < b[2]);
    const fixed = base ? rows.filter((x, i) => x.pass && !base[i].pass).length : 0, broke = base ? rows.filter((x, i) => !x.pass && base[i].pass) : [];
    $("fwo-sum").innerHTML = `
      <div class="card"><div class="label">Shifts within ±${tol} pt on A, P and Q</div><div class="stat">${pass}/${rows.length}</div><div class="note">Answers are worked out from the true timeline, not from any flow.</div></div>
      <div class="card"><div class="label">By plant</div>${byPlant.map(([p, a, n]) => `<div class="row" style="justify-content:space-between"><span>${p}</span><span class="pill ${a === n ? "good" : "bad"}">${a}/${n}</span></div>`).join("")}<div class="note" style="margin-top:6px">${badPlants.length ? `Hold the rollout: ${badPlants.map((b) => `${b[2] - b[1]} shift${b[2] - b[1] > 1 ? "s" : ""} wrong at ${b[0]}`).join(", ")}.` : "Every shift at both plants is right: safe to roll out."}</div></div>
      <div class="card"><div class="label">Against ${esc(V1)}</div>${base ? `<div class="stat">${broke.length ? `<span style="color:var(--bad)">${broke.length} newly wrong</span>` : "0 newly wrong"}</div><div class="note">${fixed} fixed${broke.length ? " · newly wrong: " + broke.map((x) => x.sh.id).join(", ") : ""}</div>` : `<div class="note">This is the first version. Pick another tab to see what it fixes and what it breaks.</div>`}</div>`;
    const cell = (v, k, bad) => `<td class="mono"${bad.includes(k) ? ' style="background:var(--bad-soft);color:var(--bad)"' : ""}>${v === undefined ? "" : sg(v)}</td>`;
    $("fwo-table").innerHTML = `<tr><th>Shift</th><th>Machine</th><th>Planted fault</th><th>OEE answer</th><th>OEE this version</th><th>ΔA</th><th>ΔP</th><th>ΔQ</th><th>Verdict</th></tr>` + rows.map((x, i) => {
      const sh = x.sh, was = base && base[i].pass && !x.pass;
      return `<tr data-id="${sh.id}" style="cursor:pointer${sel === sh.id ? ";background:var(--accent-soft)" : ""}"><td class="mono">${sh.id}</td><td>${sh.M.plant} ${sh.M.name}<div class="note">${sh.day} ${sh.late ? "14:00-22:00" : "06:00-14:00"}</div></td><td>${sh.f.map((k) => FAULTS[k][0]).join(" + ")}</td><td class="mono">${pc(sh.gold.OEE)}%</td><td class="mono">${x.f ? pc(x.f.A * x.f.P * x.f.Q) + "%" : "-"}</td>${cell(x.d && x.d.A, "A", x.bad)}${cell(x.d && x.d.P, "P", x.bad)}${cell(x.d && x.d.Q, "Q", x.bad)}<td>${x.pass ? '<span class="pill good">right</span>' : `<span class="pill bad">wrong ${x.bad.join(", ")}</span>`}${was ? ' <span class="pill warn">newly wrong</span>' : ""}</td></tr>`;
    }).join("");
    $("fwo-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    if (!sel || !SH.find((s) => s.id === sel)) sel = (rows.find((x) => !x.pass) || rows[0]).sh.id;
    detail(SH.find((s) => s.id === sel), rows.find((x) => x.sh.id === sel), cur.flows ? cur.res[sel] : null);
  }

  function detail(sh, x, f) {
    const g = sh.gold, mins = (s) => (s / 60).toFixed(1) + " min";
    const comp = [["Planned production time", mins(g.ppt), f && mins(f.ppt)], ["Run time", mins(g.run), f && mins(f.run)], ["Unplanned downtime", mins(g.down), f && mins(f.down)], ["Total parts", g.total.toLocaleString("en-US"), f && f.total.toLocaleString("en-US")], ["Rejects", g.rejects, f && f.rejects], ["Availability", pc(g.A) + "%", x.f && pc(x.f.A) + "%"], ["Performance", pc(g.P) + "%", x.f && pc(x.f.P) + "%"], ["Quality", pc(g.Q) + "%", x.f && pc(x.f.Q) + "%"], ["OEE", pc(g.OEE) + "%", x.f && pc(x.f.A * x.f.P * x.f.Q) + "%"]];
    $("fwo-detail").innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${sh.id} · ${sh.M.plant} ${sh.M.name} · ${sh.day} ${sh.late ? "late" : "early"} shift</h3>${x.pass ? '<span class="pill good">right</span>' : `<span class="pill bad">wrong ${x.bad.join(", ")}</span>`}</div>
      <p class="small" style="margin:6px 0 10px">${sh.f.map((k) => esc(FAULTS[k][1])).join(" ")} <span class="note">Ideal cycle ${sh.M.ideal} s · counter ${sh.M.counter}, polled every ${sh.M.poll} s.</span></p>
      ${chart(sh, f)}
      <div class="grid2" style="margin-top:12px"><div class="tablewrap"><table><tr><th></th><th>Worked answer</th><th>This version</th></tr>${comp.map((c) => `<tr><td>${c[0]}</td><td class="mono">${c[1]}</td><td class="mono">${c[2] === undefined || c[2] === null || c[2] === false ? "-" : c[2]}</td></tr>`).join("")}</table></div>
      <div><div class="label">Raw messages around the planted fault (device timestamps, seconds from shift start)</div><pre style="margin:0;font-size:11.5px;max-height:300px">${excerpt(sh)}</pre></div></div>`;
  }

  function download() {
    const data = { rules: { shift_s: SHIFT, small_stop_under_s: MICRO, changeover: "planned (excluded from planned production time)", break: "planned", availability: "run / planned production time", performance: "ideal cycle x total parts / run time", quality: "(total - rejects) / total" }, shifts: SH.map((sh) => ({ id: sh.id, plant: sh.M.plant, machine: sh.M.name, ideal_cycle_s: sh.M.ideal, counter: sh.M.counter, planted: sh.f, answer: { availability: +pc(sh.gold.A), performance: +pc(sh.gold.P), quality: +pc(sh.gold.Q), oee: +pc(sh.gold.OEE) }, messages: sh.msgs.map((m) => ({ topic: topic(sh, m), ...m })) })) };
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })); a.download = "oee-test-set-synthetic.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  window.addEventListener("DOMContentLoaded", () => {
    SH = SHIFTS.map(gen);
    setOpts(VERSIONS[V1]); mode = Object.keys(VERSIONS)[1]; setOpts(VERSIONS[mode]);
    ["fwo-cnt", "fwo-clk", "fwo-mic", "fwo-co", "fwo-dup"].forEach((id) => ($(id).onchange = () => { mode = "Custom settings"; tabs(); render(); }));
    $("fwo-tol").onchange = render; $("fwo-score").onclick = render; $("fwo-dl").onclick = download;
    tabs(); render();
  });
})();
