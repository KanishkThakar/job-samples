/* OTA update failure test rig (demo). Emulated Linux devices (an A/B image device and a container app device) take
   one update while the rig injects a fault: power cut, cellular link drops, a full disk, an image that fails its
   health check or does not start. Each run is simulated step by step and judged on four checks: ended on a working
   version, ended on the version it should (rolled back where it had to), stayed reachable, and reported the state it
   is really in. The update client builds are synthetic stand-ins with known bugs, not any real agent.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Two emulated device profiles. Sizes and timings are invented, chosen to look like a small edge gateway.
  const PROFILES = [
    { id: "ab", name: "Yocto + RAUC, A/B image", sub: "QEMU arm64, rootfs.0 and rootfs.1", old: "1.4.0", nw: "1.5.0", prev: "1.3.2",
      size: 220, free: 900, reserve: 20, chunk: 1.2, inst: 1.5, boot: 1.5, health: 2, checkin: 5, fallback: true, tries: 3, a: "rootfs.0", b: "rootfs.1",
      w: { dl: "downloading RAUC bundle 1.5.0 (220 MB)", inst: "installing bundle into inactive slot rootfs.1", sw: "boot order set: rootfs.1 first, 3 boot attempts", commit: "slot rootfs.1 marked good", bad: "slot rootfs.1 marked bad, boot order back to rootfs.0", partial: "slot rootfs.1 left half written; it is not in the boot order, so nothing boots from it", noboot: "kernel panic on rootfs.1, watchdog reset", hc: "app service on 1.5.0 fails its health check (port 8080 not answering)" } },
    { id: "ct", name: "Container app", sub: "Debian container host, Docker, app image", old: "2.8.1", nw: "2.9.0", prev: "2.8.0",
      size: 180, free: 900, reserve: 20, chunk: 0.8, inst: 0.5, boot: 1, health: 2, checkin: 5, fallback: false, tries: 0, a: "app:2.8.1", b: "app:2.9.0",
      w: { dl: "pulling image app:2.9.0 (180 MB of layers)", inst: "unpacking layers and creating container app:2.9.0", sw: "compose file switched to app:2.9.0", commit: "old image app:2.8.1 pruned (new version kept)", bad: "compose file switched back to app:2.8.1", partial: "incomplete layers discarded by the container runtime", noboot: "container app:2.9.0 exits with code 1 right after start", hc: "app:2.9.0 fails its health check (port 8080 not answering)" } },
  ];

  // Fault scenarios. `expect` is the version the device must end on for the run to pass.
  const SCEN = [
    { id: "clean", name: "No fault (control run)", faults: [], expect: "new" },
    { id: "pw-dl", name: "Power cut at 50% of the download", faults: ["power-download"], expect: "new" },
    { id: "pw-inst", name: "Power cut while writing the new version", faults: ["power-install"], expect: "new" },
    { id: "pw-sw", name: "Power cut right after switching to the new version", faults: ["power-switch"], expect: "new" },
    { id: "flaky", name: "Cellular link drops three times during the download (6 min each)", faults: [], down: [[3, 9], [13, 19], [23, 29]], expect: "new" },
    { id: "net-rep", name: "Link down for 40 min as the final status report is sent", faults: ["net-report"], expect: "new" },
    { id: "disk", name: "Disk nearly full: 150 MB free", faults: [], free: 150, expect: "old" },
    { id: "hc", name: "New version starts but fails its health check", faults: [], image: "hcfail", expect: "old" },
    { id: "noboot", name: "New version does not start at all", faults: [], image: "noboot", expect: "old" },
    { id: "hc-pw", name: "Health check fails, then power cut during the rollback", faults: ["power-rollback"], image: "hcfail", expect: "old" },
  ];

  // Update client builds under test. Each flag is one behaviour; the two named builds carry realistic bugs.
  const FLAGS = [
    ["precheck", "Checks free disk space before downloading (pre-condition)"],
    ["resume", "Resumes an interrupted download instead of starting again"],
    ["queue", "Keeps unsent status reports on disk and resends them"],
    ["lateCommit", "Marks the new version good only after the health check passes"],
  ];
  const BUILDS = {
    "Client build 41": { precheck: false, resume: false, retries: 2, queue: false, lateCommit: true },
    "Client build 42": { precheck: true, resume: true, retries: 2, queue: true, lateCommit: false },
  };

  function simulate(P, S, B) {
    const log = []; let t = 0; const done = new Set();
    const L = (src, msg, kind) => log.push({ t: +t.toFixed(1), src, msg, kind: kind || "" });
    const once = (k) => (S.faults.includes(k) && !done.has(k) ? (done.add(k), true) : false);
    const down = (S.down || []).map((x) => x.slice());
    const netUp = () => !down.some(([a, b]) => t >= a && t < b);
    const upAt = () => { let m = t; for (const [a, b] of down) if (m >= a && m < b) m = b; return m; };
    const other = (s) => (s === P.a ? P.b : P.a);
    const d = { slots: { [P.a]: { ver: P.old, img: "good", ok: true }, [P.b]: { ver: P.prev, img: "good", ok: true } }, primary: P.a, booted: P.a, tries: 0, agentUp: true, free: S.free || P.free };
    const srv = { version: P.old, status: "idle", lastSeen: 0 };
    const queue = []; const faults = [];

    function send(status, ver) {
      if (netUp()) { srv.status = status; srv.version = ver; srv.lastSeen = t; L("server", `report received: ${status} (running ${ver})`); }
      else if (B.queue) { queue.push({ status, ver }); L("agent", `link down; report '${status}' kept on disk for the next check-in`, "warn"); }
      else L("agent", `link down; report '${status}' sent once and lost`, "bad");
    }
    function flush() {
      if (!netUp() || !d.agentUp) return;
      while (queue.length) { const m = queue.shift(); srv.status = m.status; srv.version = m.ver; L("server", `queued report received: ${m.status} (running ${m.ver})`); }
      srv.lastSeen = t;
    }
    function start(reason) {
      L("device", reason);
      if (!P.fallback) {
        t += P.boot; d.booted = d.primary; const s = d.slots[d.booted];
        L("device", s.img === "noboot" ? P.w.noboot : `container ${d.booted} started`, s.img === "noboot" ? "bad" : "");
        return;
      }
      for (let guard = 0; guard < 12; guard++) {
        t += P.boot; const s = d.slots[d.primary];
        if (!s.ok) {
          if (d.tries === 0) { L("boot", `${d.primary}: boot attempts used up, falling back to ${other(d.primary)}`, "warn"); d.primary = other(d.primary); continue; }
          d.tries--; L("boot", `trying ${d.primary} (${d.tries} attempt${d.tries === 1 ? "" : "s"} left after this one)`);
        }
        if (s.img === "noboot") { L("device", P.w.noboot, "bad"); t += 0.5; continue; }
        d.booted = d.primary; L("device", `booted ${d.booted}, running ${s.ver}`); return;
      }
    }
    function powerCut(where) { faults.push(t); L("rig", `power cut ${where}`, "fault"); t += 2; start(P.fallback ? "power back, booting" : "power back, host boots and starts the configured container"); }
    function netReport() { if (once("net-report")) { down.push([t, t + 40]); faults.push(t); L("rig", "link down for 40 min", "fault"); } }

    function finish() {
      const end = Math.max(t, ...down.map((x) => x[1]), ...faults);
      t = end + P.checkin;
      if (d.agentUp) { L("agent", "periodic check-in (heartbeat and desired state)"); flush(); srv.lastSeen = t; }
      else L("rig", `no check-in from the device ${P.checkin} min after the last fault cleared`, "bad");
      const run = d.slots[d.booted]; const want = S.expect === "new" ? P.nw : P.old;
      const working = run.img === "good";
      const transient = ["idle", "downloading", "installing"].includes(srv.status);
      const statusOk = !transient && (srv.status === "success" ? run.ver === P.nw && working : run.ver === P.old);
      const checks = { working, expected: run.ver === want, reachable: d.agentUp && srv.lastSeen === t, reported: srv.version === run.ver && statusOk };
      return { log, down, end: t, running: run.ver, working, want, server: { ...srv }, checks, pass: Object.values(checks).every(Boolean) };
    }

    L("rig", `scenario: ${S.name}`);
    t = 1; L("agent", `check-in: desired version ${P.nw}, running ${P.old}`); flush();
    const need = Math.round(P.size * 1.25);
    if (B.precheck) {
      if (d.free < need) { L("agent", `pre-condition failed: ${d.free} MB free, ${need} MB needed; update not started`, "good"); send("precondition failed: disk space", P.old); return finish(); }
      L("agent", `pre-condition ok: ${d.free} MB free, ${need} MB needed`);
    }
    send("downloading", P.old); L("agent", P.w.dl);
    let got = 0, restarts = 0;
    while (got < 10) {
      t += P.chunk;
      if (!netUp()) {
        const at = upAt();
        if (B.resume) { L("agent", `link down at ${got * 10}%, waiting to resume`, "warn"); t = at; L("agent", `link back, resuming at ${got * 10}%`); }
        else {
          restarts++; L("agent", `link down at ${got * 10}%, download aborted (${restarts <= B.retries ? `retry ${restarts} of ${B.retries} to follow` : "no retries left"})`, "warn");
          t = at;
          if (restarts > B.retries) { L("agent", "retries used up, update abandoned", "bad"); send("failed: download", P.old); return finish(); }
          got = 0; L("agent", "link back, download starts again from 0%");
        }
        continue;
      }
      if (P.size * (got + 1) / 10 > d.free - P.reserve) {
        L("device", `write failed at ${got * 10}%: no space left on device`, "bad");
        L("agent", "agent cannot write its state file, exits, and is restarted in a loop", "bad");
        d.agentUp = false; return finish();
      }
      if (got === 5 && once("power-download")) { powerCut("at 50% of the download"); flush(); if (B.resume) L("agent", "agent back, resuming download at 50%"); else { got = 0; L("agent", "agent back, download starts again from 0%"); } continue; }
      got++;
    }
    L("agent", "download complete, checksum ok");
    send("installing", P.old); L("agent", P.w.inst);
    d.slots[P.b] = { ver: P.nw, img: "partial", ok: false };
    for (let k = 1; k <= 4; k++) {
      t += P.inst;
      if (k === 2 && once("power-install")) { powerCut("while writing the new version"); flush(); L("device", P.w.partial, "warn"); L("agent", "agent back, install starts again"); k = 0; }
    }
    d.slots[P.b] = { ver: P.nw, img: S.image || "good", ok: false };
    L("agent", "install complete");
    d.primary = P.b; d.tries = P.tries; L("agent", P.w.sw);
    if (once("power-switch")) { faults.push(t); L("rig", "power cut right after the switch, before the planned restart", "fault"); t += 2; }
    start(P.fallback ? "reboot into the new slot" : "restart with the new image");
    flush();
    if (d.booted !== P.b) { L("agent", `new version never came up; running ${d.slots[d.booted].ver} from ${d.booted}`, "good"); send("rolled back: new version did not start", P.old); return finish(); }
    if (!B.lateCommit) { d.slots[P.b].ok = true; L("agent", P.w.commit + " as soon as it is up", "warn"); netReport(); send("success", P.nw); }
    t += P.health;
    if (d.slots[P.b].img === "good") {
      L("agent", "health check passed", "good");
      if (B.lateCommit) { d.slots[P.b].ok = true; L("agent", P.w.commit); netReport(); send("success", P.nw); }
      return finish();
    }
    L("agent", `health check failed: ${P.w.hc}`, "bad");
    if (d.slots[P.b].ok) { L("agent", `new version was already marked good; nothing left to fall back to, staying on ${P.nw}`, "bad"); return finish(); }
    d.primary = P.a; L("agent", P.w.bad);
    if (once("power-rollback")) { faults.push(t); L("rig", "power cut during the rollback restart", "fault"); t += 2; }
    start(P.fallback ? "reboot into the previous slot" : "restart with the previous image");
    flush(); netReport(); send("rolled back: health check failed", P.old);
    return finish();
  }

  function runAll(B) {
    const rows = SCEN.map((S) => ({ S, res: PROFILES.map((P) => simulate(P, S, B)) }));
    const all = rows.flatMap((r) => r.res);
    const byCheck = {}; for (const k of ["working", "expected", "reachable", "reported"]) byCheck[k] = all.filter((x) => x.checks[k]).length;
    return { rows, passed: all.filter((x) => x.pass).length, total: all.length, byCheck };
  }

  // Timeline: link-down windows shaded, faults as red ticks, events as dots coloured by outcome.
  function timeline(res) {
    const W = 640, H = 84, pad = 26, T = Math.max(10, res.end);
    const x = (m) => pad + (W - 2 * pad) * Math.min(m, T) / T;
    const col = { fault: "#b3261e", bad: "#b3261e", warn: "#8a5a00", good: "#1f7a4d", "": "#2f5bea" };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Run timeline in minutes">`;
    for (const [a, b] of res.down) s += `<rect x="${x(a)}" y="14" width="${Math.max(1, x(b) - x(a))}" height="36" fill="#fdf1d8"/>`;
    s += `<line x1="${pad}" y1="32" x2="${W - pad}" y2="32" stroke="#c9c7bf"/>`;
    for (const e of res.log) {
      if (e.kind === "fault") s += `<line x1="${x(e.t)}" y1="10" x2="${x(e.t)}" y2="54" stroke="#b3261e" stroke-width="2"/>`;
      else s += `<circle cx="${x(e.t)}" cy="32" r="4" fill="${col[e.kind]}"><title>${esc(e.t + " min: " + e.msg)}</title></circle>`;
    }
    for (let m = 0; m <= T; m += T > 60 ? 20 : 10) s += `<text x="${x(m)}" y="72" font-size="10" text-anchor="middle" fill="#5d6170">${m}</text>`;
    s += `<text x="${W - pad}" y="82" font-size="10" text-anchor="end" fill="#5d6170">minutes (shaded = link down, red line = injected fault)</text></svg>`;
    return s;
  }

  const state = { build: "Client build 41", custom: { precheck: true, resume: true, retries: 2, queue: true, lateCommit: true }, sel: [0, 0] };
  const cur = () => (state.build === "Custom" ? state.custom : BUILDS[state.build]);
  const tick = (ok) => `<span class="pill ${ok ? "good" : "bad"}" title="${ok ? "pass" : "fail"}">${ok ? "✓" : "✗"}</span>`;

  function render() {
    const B = cur(); const R = runAll(B); const base = runAll(BUILDS["Client build 41"]);
    document.getElementById("qb-tabs").innerHTML = Object.keys(BUILDS).concat("Custom").map((k) => `<button data-b="${esc(k)}" class="${k === state.build ? "on" : ""}">${esc(k)}</button>`).join("");
    document.getElementById("qb-flags").innerHTML = FLAGS.map(([k, label]) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-f="${k}" ${B[k] ? "checked" : ""} ${state.build === "Custom" ? "" : "disabled"}> ${esc(label)}</label>`).join("") +
      `<div class="note small" style="margin-top:4px">${state.build === "Custom" ? "Tick behaviours to build your own client and re-run every scenario." : "Switch to Custom to change these."}</div>`;
    const pct = (n) => Math.round((100 * n) / R.total);
    document.getElementById("qb-sum").innerHTML = `<div class="grid3" style="margin-bottom:10px">
      <div class="card"><div class="label">Runs passed</div><div class="stat">${R.passed}<small> / ${R.total}</small></div></div>
      <div class="card"><div class="label">Per check</div><div class="small">Working version ${R.byCheck.working}/${R.total}<br>Expected version ${R.byCheck.expected}/${R.total}<br>Reachable ${R.byCheck.reachable}/${R.total}<br>Reported state ${R.byCheck.reported}/${R.total}</div></div>
      <div class="card"><div class="label">Pass rate</div><div class="stat">${pct(R.passed)}<small>%</small></div><div class="bar" style="margin-top:6px"><span style="width:${pct(R.passed)}%"></span></div></div></div>`;
    const changes = [];
    R.rows.forEach((r, i) => r.res.forEach((x, j) => { const b = base.rows[i].res[j]; if (b.pass !== x.pass) changes.push(`${x.pass ? '<span class="pill good">fixed</span>' : '<span class="pill bad">regressed</span>'} ${esc(r.S.name)} · ${esc(PROFILES[j].name)}`); }));
    document.getElementById("qb-reg").innerHTML = state.build === "Client build 41" ? `<div class="note small">Build 41 is the baseline; other builds are compared with it.</div>` :
      `<div class="label">Compared with client build 41</div>${changes.length ? changes.map((c) => `<div class="small" style="margin:3px 0">${c}</div>`).join("") : '<div class="note small">Same results as build 41.</div>'}`;
    const head = `<tr><th rowspan="2">Scenario</th>${PROFILES.map((P) => `<th colspan="5">${esc(P.name)}<div class="note small">${esc(P.sub)}</div></th>`).join("")}</tr><tr>${PROFILES.map(() => "<th>Work</th><th>Exp</th><th>Reach</th><th>Rep</th><th></th>").join("")}</tr>`;
    const body = R.rows.map((r, i) => `<tr><td class="small">${esc(r.S.name)}<div class="note small">must end on ${r.S.expect === "new" ? "the new version" : "the old version"}</div></td>${r.res.map((x, j) =>
      `${["working", "expected", "reachable", "reported"].map((k) => `<td>${tick(x.checks[k])}</td>`).join("")}<td><button class="btn small ${state.sel[0] === i && state.sel[1] === j ? "" : "ghost"}" data-sel="${i},${j}">log</button></td>`).join("")}</tr>`).join("");
    document.getElementById("qb-matrix").innerHTML = `<table><thead>${head}</thead><tbody>${body}</tbody></table>`;
    const [si, pj] = state.sel; const x = R.rows[si].res[pj]; const P = PROFILES[pj];
    document.getElementById("qb-detail").innerHTML = `<div class="card ${x.pass ? "" : ""}"><div class="row" style="justify-content:space-between"><div><b>${esc(R.rows[si].S.name)}</b> · ${esc(P.name)}</div><span class="pill ${x.pass ? "good" : "bad"}">${x.pass ? "pass" : "fail"}</span></div>
      <div class="small" style="margin:6px 0">Device ends on <b class="mono">${esc(x.running)}</b> (${x.working ? "healthy" : "broken"}; must be ${esc(x.want)}). Server shows <b class="mono">${esc(x.server.version)}</b>, status ‘${esc(x.server.status)}’.</div>
      ${timeline(x)}
      <div class="tablewrap" style="max-height:300px;overflow:auto;margin-top:8px"><table><thead><tr><th>min</th><th>from</th><th>event</th></tr></thead><tbody>${x.log.map((e) => `<tr><td class="mono small">${e.t}</td><td class="small">${esc(e.src)}</td><td class="small">${e.kind === "fault" ? '<span class="pill bad">fault</span> ' : e.kind === "bad" ? '<span class="pill bad">!</span> ' : e.kind === "warn" ? '<span class="pill warn">!</span> ' : ""}${esc(e.msg)}</td></tr>`).join("")}</tbody></table></div></div>`;
    const rep = R.rows.flatMap((r) => r.res.map((y, j) => ({ scenario: r.S.id, device: PROFILES[j].id, pass: y.pass, ...y.checks, running: y.running, server_version: y.server.version, server_status: y.server.status })));
    document.getElementById("qb-json").textContent = JSON.stringify({ build: state.build, behaviours: B, passed: R.passed, total: R.total, runs: rep }, null, 1);
  }

  window.addEventListener("DOMContentLoaded", () => {
    const root = document.getElementById("qb-root");
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-b]"); if (b) { state.build = b.dataset.b; render(); return; }
      const s = e.target.closest("[data-sel]"); if (s) { state.sel = s.dataset.sel.split(",").map(Number); render(); }
    });
    root.addEventListener("change", (e) => { const f = e.target.dataset && e.target.dataset.f; if (f && state.build === "Custom") { state.custom[f] = e.target.checked; render(); } });
    render();
  });
})();
