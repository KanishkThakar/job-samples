/* Robot task log replay checks (demo). Four synthetic shifts of a live-warehouse pilot: a WMS releases order lines
   in waves, two invented human-like robot types pick them to totes, and every message between the WMS, the robot
   adapters, the wrist scanners and the people who take exceptions is logged. Problems are planted on purpose:
   dropped and re-sent task assignments, timeouts that hand a line to a person while the robot finishes it anyway,
   picks confirmed without a matching scan, adapter stalls that leave robots idle while lines queue, and a pilot order
   mix tilted to easy aisles. A replay checks every WMS-to-robot handoff, and compares verified throughput and exception
   rates with a manual baseline on the same order mix. Robots, vendors, the site and all numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const clock = (sh, t) => { const s = sh.start * 3600 + Math.round(t); return `${String(Math.floor(s / 3600) % 24).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

  // ---------- Site, robot types, strata (all synthetic) ----------
  const STRATA = ["A-L", "A-H", "C-L", "C-H"];
  const STRATUM_NAME = { "A-L": "front aisles, under 8 kg", "A-H": "front aisles, 8 to 15 kg", "C-L": "back aisles and top shelves, under 8 kg", "C-H": "back aisles and top shelves, 8 to 15 kg" };
  const PILOT_MIX = { "A-L": 0.55, "A-H": 0.2, "C-L": 0.17, "C-H": 0.08 }, SITE_MIX = { "A-L": 0.3, "A-H": 0.25, "C-L": 0.25, "C-H": 0.2 };
  const TYPES = {
    K: { name: "Kestrava K2 (bipedal)", base: { "A-L": 70, "A-H": 105, "C-L": 110, "C-H": 160 }, exc: { "A-L": 0.02, "A-H": 0.05, "C-L": 0.07, "C-H": 0.12 }, lat: () => 1.5, ackLoss: 0, scanLate: 0.15 },
    O: { name: "Ombrin H1 (wheeled base)", base: { "A-L": 80, "A-H": 95, "C-L": 135, "C-H": 150 }, exc: { "A-L": 0.03, "A-H": 0.04, "C-L": 0.09, "C-H": 0.1 }, lat: (r) => 2 + 18 * r(), ackLoss: 0.01, scanLate: 0 },
  };
  const ROBOTS = [{ id: "K-01", t: "K" }, { id: "K-02", t: "K" }, { id: "O-01", t: "O" }, { id: "O-02", t: "O" }];
  const SHIFTS = [{ id: "S1", label: "Tue early", start: 6 }, { id: "S2", label: "Tue late", start: 14 }, { id: "S3", label: "Wed early", start: 6 }, { id: "S4", label: "Wed late", start: 14 }];
  const LEN = 8 * 3600, WAVE = 1800, TIMEOUT = 240, ACK_WAIT = 15, REASONS = ["grasp failed", "item not found at location", "tote full", "path blocked"];
  const pickStratum = (r, mix) => { let u = r(); for (const s of STRATA) { u -= mix[s]; if (u <= 0) return s; } return "C-H"; };

  // ---------- Simulation: the logs as recorded (truth kept separately for scoring the checker) ----------
  function simulate(sh, si) {
    const r = rng(9000 + si * 131), msgs = [], tasks = {}, truth = { dropped: [], resent: [], timeoutDouble: [], noScan: [], wrongScan: [], stalls: [] };
    const log = (t, src, type, task, extra) => msgs.push({ t: Math.round(t * 10) / 10, src, type, task, ...(extra || {}) });
    // Waves of order lines
    const queue = []; let n = 0;
    for (let w = 0; w * WAVE < LEN - 600; w++) {
      const rel = w * WAVE + 30, size = Math.round(62 + 10 * r()), ids = [];
      for (let k = 0; k < size; k++) { const id = `9${si + 1}${String(++n).padStart(4, "0")}`, s = pickStratum(r, PILOT_MIX); tasks[id] = { id, s, tote: `TT${(100000 + Math.floor(r() * 899999))}`, loc: `${s[0]}${String(1 + Math.floor(r() * 18)).padStart(2, "0")}-${s[2] === "H" ? 1 + Math.floor(r() * 2) : 3 + Math.floor(r() * 3)}`, rel }; queue.push(id); ids.push(id); }
      log(rel, "WMS", "WAVE_RELEASE", null, { lines: ids.length, ids });
    }
    // Adapter stalls on the wheeled robots: no assignments for a few minutes although lines are queued
    const stalls = {}; ROBOTS.forEach((rb) => (stalls[rb.id] = rb.t === "O" ? [0, 1].map((k) => { const a = 3600 * (1.5 + 3 * k) + r() * 3000; return [a, a + 200 + r() * 260]; }) : []));
    const free = Object.fromEntries(ROBOTS.map((rb) => [rb.id, 5])), charged = {};
    const charge = Object.fromEntries(ROBOTS.map((rb, i) => [rb.id, 3.5 * 3600 + i * 900 + r() * 600]));
    let qi = 0;
    while (true) {
      const rb = ROBOTS.reduce((a, b) => (free[a.id] <= free[b.id] ? a : b)), T = TYPES[rb.t];
      let t = free[rb.id]; if (t > LEN - 60) break;
      if (!charged[rb.id] && t >= charge[rb.id]) { log(t, rb.id, "CHARGE_START", null); free[rb.id] = t + 1800; log(t + 1800, rb.id, "CHARGE_END", null); charged[rb.id] = true; continue; }
      if (qi >= queue.length) break;
      const id = queue[qi]; if (tasks[id].rel > t) { free[rb.id] = tasks[id].rel; continue; }
      for (const [a, b] of stalls[rb.id]) if (t >= a && t < b) { if (!truth.stalls.some((x) => x.robot === rb.id && x.b === b)) truth.stalls.push({ robot: rb.id, a: t, b }); t = b; } // only stalls that held up a request count
      const ta = t + T.lat(r); qi++;
      const task = tasks[id]; task.robot = rb.id;
      log(ta, "WMS", "TASK_ASSIGN", id, { robot: rb.id, loc: task.loc, tote: task.tote });
      if (rb.t === "O" && r() < 0.006) { truth.dropped.push(id); free[rb.id] = ta + 3; continue; } // assignment lost; nobody retries
      const resend = r() < T.ackLoss;
      if (!resend) log(ta + 0.5 + r(), rb.id, "TASK_ACK", id);
      const runs = resend ? 2 : 1; let tt = ta;
      if (resend) { truth.resent.push(id); log(ta + ACK_WAIT, "WMS", "TASK_ASSIGN", id, { robot: rb.id, loc: task.loc, tote: task.tote, retry: true }); }
      for (let k = 0; k < runs; k++) {
        const d = T.base[task.s] * Math.exp(0.25 * gauss(r));
        if (k === 1) { tt += 4; log(tt + 0.8, rb.id, "TASK_ACK", id); }
        if (r() < T.exc[task.s]) {
          const te = tt + d * 0.4; log(te, rb.id, "EXCEPTION", id, { reason: REASONS[Math.floor(r() * REASONS.length)] }); log(te + 2, "WMS", "HANDOFF_TO_HUMAN", id);
          log(te + 120 + r() * 240, "HUMAN", "HUMAN_DONE", id); tt = te + 20; continue;
        }
        const tp = tt + 0.55 * d, plantNo = r() < 0.006, plantWrong = !plantNo && r() < 0.003;
        log(tp, rb.id, "PICK_CONFIRM", id, { tote: task.tote });
        if (plantNo) truth.noScan.push(id);
        else { const late = r() < T.scanLate; log(tp + (late ? 1 + 2 * r() : -1 - r()), rb.id, "SCAN", id, { barcode: plantWrong ? task.tote.slice(0, -1) + ((+task.tote.slice(-1) + 1) % 10) : task.tote }); if (plantWrong) truth.wrongScan.push(id); }
        log(tt + 0.9 * d, rb.id, "PLACE_CONFIRM", id);
        if (d > TIMEOUT && k === 0) { log(tt + TIMEOUT, "WMS", "TIMEOUT", id); log(tt + TIMEOUT + 1, "WMS", "HANDOFF_TO_HUMAN", id); log(tt + TIMEOUT + 150 + r() * 120, "HUMAN", "HUMAN_DONE", id); truth.timeoutDouble.push(id); }
        log(tt + d, rb.id, "TASK_DONE", id); tt = tt + d;
      }
      free[rb.id] = tt + 3;
    }
    msgs.sort((a, b) => a.t - b.t);
    return { sh, msgs, tasks, truth, queueLeft: queue.length - qi };
  }

  // Manual baseline: picker logs from the same weeks, on the site's own order mix.
  function manualLog() { const r = rng(4242), base = { "A-L": 50, "A-H": 65, "C-L": 70, "C-H": 85 }, L = []; for (let i = 0; i < 6000; i++) { const s = pickStratum(r, SITE_MIX); L.push({ s, sec: base[s] * Math.exp(0.3 * gauss(r)), exc: r() < 0.01 }); } return { L, util: 0.86 }; }

  // ---------- The replay checker: reads messages only ----------
  function replay(run) {
    const by = {}, robotMsgs = {}, out = { tasks: {}, robots: {} };
    for (const m of run.msgs) { if (m.task) (by[m.task] = by[m.task] || []).push(m); if (ROBOTS.some((r) => r.id === m.src)) (robotMsgs[m.src] = robotMsgs[m.src] || []).push(m); }
    const master = run.tasks; // WMS order lines with the expected tote
    for (const [id, ms] of Object.entries(by)) {
      const c = (type) => ms.filter((m) => m.type === type), assigns = c("TASK_ASSIGN"), robot = assigns[0] && assigns[0].robot, issues = [];
      const done = c("TASK_DONE"), acks = c("TASK_ACK"), human = c("HUMAN_DONE"), exc = c("EXCEPTION"), to = c("TIMEOUT");
      for (const a of assigns) { const ack = acks.find((k) => k.t >= a.t && k.t - a.t <= 10); if (!ack && !a.retry) issues.push(acks.length ? "acknowledged late" : "no acknowledgement"); }
      if (assigns.length > 1) issues.push(`assignment sent ${assigns.length} times`);
      if (!acks.length && !done.length && !human.length && !exc.length) issues.push("dropped: assigned, never acknowledged, never closed");
      if (done.length > 1) issues.push(`robot reported done ${done.length} times: line picked twice`);
      if (to.length && done.some((d) => d.t > to[0].t)) issues.push("timed out and handed to a person, then the robot finished it too: line picked twice");
      for (const p of c("PICK_CONFIRM")) {
        const sc = c("SCAN").filter((s) => s.src === p.src && Math.abs(s.t - p.t) <= 5);
        if (!sc.length) issues.push("pick confirmed with no scan within 5 s");
        else if (!sc.some((s) => s.barcode === master[id].tote)) issues.push(`scan ${sc[0].barcode} does not match tote ${master[id].tote}`);
      }
      for (const d of done) if (!c("PLACE_CONFIRM").some((p) => p.t <= d.t)) issues.push("done reported before place");
      const verified = !issues.length && done.length === 1 && !to.length;
      const t0 = assigns.length ? assigns[0].t : 0, t1 = Math.max(...ms.filter((m) => m.src === robot).map((m) => m.t).concat([t0]));
      out.tasks[id] = { id, s: master[id].s, robot, type: robot ? robot[0] : null, issues, verified, handed: exc.length > 0 || to.length > 0, exc: exc.length, timeout: to.length > 0, busy: t1 - t0, t0, t1, ms, human: human.reduce((a, h) => a + h.t - (exc[0] || to[0] || h).t, 0) };
    }
    // Idle while lines are queued: a robot is free (not on a task, not charging) and released lines are unassigned.
    const rel = run.msgs.filter((m) => m.type === "WAVE_RELEASE"), firstAssign = {};
    for (const m of run.msgs) if (m.type === "TASK_ASSIGN" && !(m.task in firstAssign)) firstAssign[m.task] = m.t;
    const queued = (t) => rel.filter((w) => w.t <= t).reduce((a, w) => a + w.ids.filter((id) => !(id in firstAssign) || firstAssign[id] > t).length, 0);
    for (const rb of ROBOTS) {
      const ts = Object.values(out.tasks).filter((x) => x.robot === rb.id).sort((a, b) => a.t0 - b.t0), ms = robotMsgs[rb.id] || [];
      const cs = ms.find((m) => m.type === "CHARGE_START"), ce = ms.find((m) => m.type === "CHARGE_END");
      const busy = ts.map((x) => [x.t0, x.t1 + 3]).concat(cs && ce ? [[cs.t, ce.t]] : []).sort((a, b) => a[0] - b[0]);
      const gaps = []; let cur = 5;
      for (const [a, b] of busy) { if (a - cur > 60 && queued(cur + 30) > 0) { let s = cur; while (s < a && queued(s) === 0) s += 15; if (a - s > 60) gaps.push([s, a]); } cur = Math.max(cur, b); }
      out.robots[rb.id] = { gaps, idleQ: gaps.reduce((a, [x, y]) => a + y - x, 0), hours: (LEN - (cs && ce ? ce.t - cs.t : 0)) / 3600, busy, tasks: ts };
    }
    out.open = Object.keys(master).filter((id) => !by[id]).length;
    return out;
  }

  // ---------- Metrics ----------
  const RUNS = SHIFTS.map(simulate), REPLAYS = RUNS.map(replay), MANUAL = manualLog();
  const manualRate = (mix) => { const tpl = {}; for (const s of STRATA) { const xs = MANUAL.L.filter((x) => x.s === s); tpl[s] = xs.reduce((a, x) => a + x.sec, 0) / xs.length; } return (3600 * MANUAL.util) / STRATA.reduce((a, s) => a + mix[s] * tpl[s], 0); };
  function metrics(shiftSel, typeSel, mix) {
    const reps = REPLAYS.filter((_, i) => shiftSel === "all" || SHIFTS[i].id === shiftSel);
    const robots = ROBOTS.filter((rb) => typeSel === "all" || rb.t === typeSel);
    const T = reps.flatMap((rp) => Object.values(rp.tasks)).filter((x) => x.robot && robots.some((rb) => rb.id === x.robot));
    const hours = reps.reduce((a, rp) => a + robots.reduce((b, rb) => b + rp.robots[rb.id].hours, 0), 0);
    const idle = reps.reduce((a, rp) => a + robots.reduce((b, rb) => b + rp.robots[rb.id].idleQ, 0), 0);
    const doneMsgs = T.reduce((a, x) => a + x.ms.filter((m) => m.type === "TASK_DONE").length, 0), verified = T.filter((x) => x.verified).length;
    const busyAll = T.reduce((a, x) => a + x.busy, 0), util = busyAll / (hours * 3600);
    const tpl = {}; for (const s of STRATA) { const xs = T.filter((x) => x.s === s), v = xs.filter((x) => x.verified).length; tpl[s] = v ? xs.reduce((a, x) => a + x.busy, 0) / v : NaN; }
    const adj = (m) => (3600 * util) / STRATA.reduce((a, s) => a + m[s] * tpl[s], 0);
    const count = (re) => T.filter((x) => x.issues.some((i) => re.test(i))).length;
    return { n: T.length, hours, idle, doneMsgs, verified, reported: doneMsgs / hours, verifiedRate: verified / hours, mixed: adj(mix), pilotAdj: adj(PILOT_MIX), manual: manualRate(mix), tpl, util,
      exc: T.filter((x) => x.exc).length, timeouts: T.filter((x) => x.timeout).length, handed: T.filter((x) => x.handed).length, humanMin: T.reduce((a, x) => a + x.human, 0) / 60,
      dropped: count(/^dropped/), twice: count(/picked twice/), noScan: count(/no scan/), wrong: count(/does not match/), flagged: T.filter((x) => x.issues.length).length, T };
  }
  function truthCheck() {
    const rows = [["Dropped assignment", "dropped", /^dropped/], ["Assignment re-sent, line picked twice", "resent", /sent 2 times/], ["Timeout handed to a person, robot finished too", "timeoutDouble", /timed out/], ["Pick confirmed without a scan", "noScan", /no scan/], ["Scan of the wrong tote", "wrongScan", /does not match/]];
    const res = rows.map(([label, k, re]) => { const planted = RUNS.flatMap((r) => r.truth[k]), flagged = REPLAYS.flatMap((rp) => Object.values(rp.tasks).filter((x) => x.issues.some((i) => re.test(i))).map((x) => x.id)); return { label, planted: planted.length, caught: planted.filter((id) => flagged.includes(id)).length, extra: flagged.filter((id) => !planted.includes(id)).length }; });
    const st = RUNS.flatMap((r, i) => r.truth.stalls.map((s) => ({ ...s, i }))), gaps = REPLAYS.flatMap((rp, i) => Object.entries(rp.robots).flatMap(([id, x]) => x.gaps.map(([a, b]) => ({ robot: id, a, b, i }))));
    res.push({ label: "Adapter stall: idle while lines queued", planted: st.length, caught: st.filter((s) => gaps.some((g) => g.i === s.i && g.robot === s.robot && g.a < s.b && g.b > s.a)).length, extra: gaps.filter((g) => !st.some((s) => g.i === s.i && g.a < s.b && g.b > s.a)).length }); // a stall on one robot can leave lines waiting for another
    return res;
  }

  // ---------- Rendering ----------
  function timeline(ri, typeSel) {
    const rp = REPLAYS[ri], sh = SHIFTS[ri], robots = ROBOTS.filter((rb) => typeSel === "all" || rb.t === typeSel), W = 900, L = 56, R = 8, rowH = 26, Ht = robots.length * rowH + 30;
    const x = (t) => L + (t / LEN) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Robot timeline for shift ${esc(sh.label)}">`;
    for (let h = 0; h <= 8; h++) s += `<line x1="${x(h * 3600)}" x2="${x(h * 3600)}" y1="4" y2="${Ht - 22}" stroke="#ecebe5"/><text x="${x(h * 3600)}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${String((sh.start + h) % 24).padStart(2, "0")}:00</text>`;
    robots.forEach((rb, k) => {
      const y = 6 + k * rowH, rr = rp.robots[rb.id];
      s += `<text x="${L - 6}" y="${y + 14}" font-size="11.5" text-anchor="end" fill="#17181c">${rb.id}</text>`;
      for (const [a, b] of rr.busy) if (b - a > 1500) s += `<rect x="${x(a)}" y="${y}" width="${x(b) - x(a)}" height="18" fill="#d9d7cf"/>`;
      for (const tk of rr.tasks) s += `<rect x="${x(tk.t0)}" y="${y}" width="${Math.max(0.8, x(tk.t1) - x(tk.t0))}" height="18" fill="${tk.issues.length ? "#b3261e" : tk.handed ? "#2f5bea" : "#5a9b78"}"/>`;
      for (const [a, b] of rr.gaps) s += `<rect x="${x(a)}" y="${y + 19}" width="${x(b) - x(a)}" height="5" fill="#c08a2c"/>`;
    });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#5a9b78"></span> verified pick</span><span><span style="display:inline-block;width:12px;height:10px;background:#2f5bea"></span> handed to a person</span><span><span style="display:inline-block;width:12px;height:10px;background:#b3261e"></span> flagged by a handoff check</span><span><span style="display:inline-block;width:12px;height:10px;background:#d9d7cf"></span> charging</span><span><span style="display:inline-block;width:12px;height:5px;background:#c08a2c"></span> idle while lines queued</span></div>`;
  }
  let selTask = null;
  function render() {
    const shiftSel = document.getElementById("lb-shift").value, typeSel = document.getElementById("lb-type").value, mixSel = document.getElementById("lb-mix").value, mix = mixSel === "site" ? SITE_MIX : PILOT_MIX;
    const M = metrics(shiftSel, typeSel, mix), Mp = metrics(shiftSel, typeSel, PILOT_MIX);
    document.getElementById("lb-stats").innerHTML = `
      <div class="card"><div class="label">Lines per robot-hour</div><div class="stat">${M.verifiedRate.toFixed(1)} <small>verified, vs ${M.reported.toFixed(1)} from TASK_DONE messages</small></div><div class="note">${M.doneMsgs - M.verified} done messages are not verified picks: repeats, missing or wrong scans, and lines that had timed out.</div></div>
      <div class="card"><div class="label">Against the manual baseline</div><div class="stat">${(M.mixed / M.manual * 100).toFixed(0)}% <small>of manual on the ${mixSel === "site" ? "site's" : "pilot's"} order mix</small></div><div class="note">Robots ${M.mixed.toFixed(1)} vs people ${M.manual.toFixed(1)} lines per hour, both on the same mix. The naive comparison (every TASK_DONE on the pilot's easy-aisle mix against the manual site average) says ${(Mp.reported / manualRate(SITE_MIX) * 100).toFixed(0)}%.</div></div>
      <div class="card"><div class="label">Handed back to people</div><div class="stat">${(100 * M.handed / M.n).toFixed(1)}% <small>of ${M.n.toLocaleString("en-GB")} lines</small></div><div class="note">${M.exc} exceptions and ${M.timeouts} timeouts took ${M.humanMin.toFixed(0)} minutes of people's time; robots sat idle with lines queued for ${(M.idle / 60).toFixed(0)} minutes.</div></div>`;
    const typeRows = ["K", "O"].filter((t) => typeSel === "all" || t === typeSel).map((t) => { const m = metrics(shiftSel, t, mix); return `<tr><td><b>${esc(TYPES[t].name)}</b></td><td class="mono">${m.n}</td><td class="mono">${m.verified}</td><td class="mono">${m.dropped}</td><td class="mono">${m.twice}</td><td class="mono">${m.noScan + m.wrong}</td><td class="mono">${(100 * m.exc / m.n).toFixed(1)}%</td><td class="mono">${(m.idle / 60).toFixed(0)} min</td><td class="mono">${m.reported.toFixed(1)}</td><td class="mono">${m.verifiedRate.toFixed(1)}</td><td class="mono">${m.mixed.toFixed(1)}</td></tr>`; }).join("");
    document.getElementById("lb-types").innerHTML = `<table><tr><th>Robot type</th><th>Lines assigned</th><th>Verified</th><th>Dropped</th><th>Picked twice</th><th>Scan missing or wrong</th><th>Exceptions</th><th>Idle with queue</th><th>Reported / h</th><th>Verified / h</th><th>On ${mixSel === "site" ? "site" : "pilot"} mix / h</th></tr>${typeRows}<tr><td><b>Manual pickers</b> <span class="note small">baseline</span></td><td colspan="7" class="note small">${MANUAL.L.length.toLocaleString("en-GB")} logged lines from the site's own mix, ${Math.round(MANUAL.util * 100)}% of paid time on lines; rate re-weighted to the selected mix</td><td colspan="3" class="mono">${M.manual.toFixed(1)}</td></tr></table>`;
    document.getElementById("lb-strata").innerHTML = `<table><tr><th>Stratum</th><th>Pilot mix</th><th>Site mix</th><th>Robot seconds per verified line</th><th>Manual seconds per line</th></tr>${STRATA.map((s) => { const xs = MANUAL.L.filter((x) => x.s === s); return `<tr><td>${s} <span class="note small">${esc(STRATUM_NAME[s])}</span></td><td class="mono">${Math.round(PILOT_MIX[s] * 100)}%</td><td class="mono">${Math.round(SITE_MIX[s] * 100)}%</td><td class="mono">${M.tpl[s].toFixed(0)}</td><td class="mono">${(xs.reduce((a, x) => a + x.sec, 0) / xs.length).toFixed(0)}</td></tr>`; }).join("")}</table>`;
    const tc = truthCheck();
    document.getElementById("lb-truth").innerHTML = `<table><tr><th>Planted problem (all shifts)</th><th>Planted</th><th>Flagged by the replay</th><th>Flagged without a plant</th></tr>${tc.map((x) => `<tr><td>${esc(x.label)}</td><td class="mono">${x.planted}</td><td><span class="pill ${x.caught === x.planted ? "good" : "bad"}">${x.caught}/${x.planted}</span></td><td class="mono">${x.extra}</td></tr>`).join("")}</table>`;
    const ri = shiftSel === "all" ? 0 : SHIFTS.findIndex((s) => s.id === shiftSel);
    document.getElementById("lb-tl-label").textContent = `Shift ${SHIFTS[ri].id}, ${SHIFTS[ri].label}`;
    document.getElementById("lb-tl").innerHTML = timeline(ri, typeSel);
    const flagged = M.T.filter((x) => x.issues.length).sort((a, b) => a.id.localeCompare(b.id)); // ids start with the shift number
    if (!flagged.some((x) => x.id === selTask)) selTask = flagged.length ? flagged[0].id : null;
    document.getElementById("lb-issues").innerHTML = `<table><tr><th>Line</th><th>Robot</th><th>Stratum</th><th>What the replay found</th></tr>${flagged.map((x) => `<tr data-id="${x.id}" style="cursor:pointer${x.id === selTask ? ";background:var(--accent-soft)" : ""}"><td class="mono">${x.id}</td><td>${x.robot}</td><td>${x.s}</td><td class="small">${x.issues.map(esc).join("; ")}</td></tr>`).join("")}</table>`;
    document.querySelectorAll("#lb-issues tr[data-id]").forEach((tr) => (tr.onclick = () => { selTask = tr.dataset.id; render(); }));
    const tk = flagged.find((x) => x.id === selTask), shOf = tk ? SHIFTS[REPLAYS.findIndex((rp) => rp.tasks[tk.id])] : null;
    document.getElementById("lb-msgs").innerHTML = tk ? `<div class="label">Messages for line ${tk.id} (${esc(shOf.label)})</div><pre style="max-height:300px;margin:0">${esc(tk.ms.map((m) => `${clock(shOf, m.t)}  ${m.src.padEnd(6)} ${m.type}${m.robot ? " robot=" + m.robot : ""}${m.tote ? " tote=" + m.tote : ""}${m.barcode ? " barcode=" + m.barcode : ""}${m.reason ? " reason=" + m.reason : ""}${m.retry ? " (retry)" : ""}`).join("\n"))}</pre>` : '<div class="note">No flagged lines for this selection.</div>';
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("lb-shift").innerHTML = `<option value="all">All 4 shifts</option>` + SHIFTS.map((s) => `<option value="${s.id}">${s.id} · ${esc(s.label)} (${String(s.start).padStart(2, "0")}:00 to ${String(s.start + 8).padStart(2, "0")}:00)</option>`).join("");
    document.getElementById("lb-type").innerHTML = `<option value="all">Both robot types</option>` + Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${esc(t.name)}</option>`).join("");
    ["lb-shift", "lb-type", "lb-mix"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
