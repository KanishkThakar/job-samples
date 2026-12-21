/* Over-the-air patch rollout test set (demo). Ten simulated device fleets for one invented Flutter app, with hard
   cases planted on purpose: a patch built for one release next to devices on an older build of the same version, a
   rollback in the middle of a percentage rollout, a rollout that has to reach devices left out of an earlier one,
   downloads that drop halfway, an app killed while a patch is written, a patch built with a different Flutter version
   than its release, and clean patches that should apply simply. Every device in every case is marked by hand with
   which patches it should download and what it should run at the end. Each updater release is a set of behaviours
   run through a small event simulator; the script reports wrong targeting, partial installs and failed rollbacks.
   The updater rules here are an invented model for this test set, not any real product's updater.
   App, devices, buckets and versions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented app and releases. Each release records the Flutter version it was built with (placeholder labels).
  const APP = "Quillon Pantry";
  const RELEASE_FLUTTER = { "2.3.0+31": "F1", "2.3.0+32": "F1", "2.4.0+35": "F1", "2.5.0+40": "F1" };
  // Device: id, os, release, track, bucket (0 to 99, what an invented hash of the device id would assign), run (patch it runs, 0 = release as shipped), have (patches fully installed).
  const dv = (id, os, release, track, bucket, run, have) => ({ id, os, release, track, bucket, run: run || 0, have: have || (run ? [run] : []) });
  // Steps: pub (console publishes a patch), pct (console changes the rollout), back (console rolls a patch back), store (device installs a new store release), go (devices launch; net = share of the download that arrives; kill = app killed while the patch is written).
  const CASES = [
    { id: "S1", trap: "clean patch", title: "A fix for the current release, sent to everyone",
      devices: [dv("dev-9101", "Android", "2.4.0+35", "stable", 14), dv("dev-9102", "iOS", "2.4.0+35", "stable", 63), dv("dev-9103", "Android", "2.4.0+35", "stable", 88), dv("dev-9104", "iOS", "2.4.0+35", "stable", 31)],
      steps: [{ pub: { n: 1, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 100 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9101": [[1], 1], "dev-9102": [[1], 1], "dev-9103": [[1], 1], "dev-9104": [[1], 1] } },
    { id: "S2", trap: "clean patch", title: "A patch staged on the beta track only",
      devices: [dv("dev-9111", "Android", "2.4.0+35", "beta", 22, 1), dv("dev-9112", "iOS", "2.4.0+35", "beta", 70, 1), dv("dev-9113", "Android", "2.4.0+35", "stable", 9, 1), dv("dev-9114", "iOS", "2.4.0+35", "stable", 47, 1)],
      steps: [{ pub: { n: 2, release: "2.4.0+35", track: "beta", flutter: "F1", pct: 100 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9111": [[2], 2], "dev-9112": [[2], 2], "dev-9113": [[], 1], "dev-9114": [[], 1] } },
    { id: "S3", trap: "mismatched release", title: "A patch built for 2.3.0+32 while some devices are still on 2.3.0+31",
      devices: [dv("dev-9121", "Android", "2.3.0+32", "stable", 5), dv("dev-9122", "iOS", "2.3.0+32", "stable", 58), dv("dev-9123", "Android", "2.3.0+31", "stable", 26), dv("dev-9124", "iOS", "2.3.0+31", "stable", 91)],
      steps: [{ pub: { n: 1, release: "2.3.0+32", track: "stable", flutter: "F1", pct: 100 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9121": [[1], 1], "dev-9122": [[1], 1], "dev-9123": [[], 0], "dev-9124": [[], 0] } },
    { id: "S4", trap: "rollback during a percentage rollout", title: "Patch 4 at 25%, rolled back after some devices run it",
      devices: [dv("dev-9131", "Android", "2.4.0+35", "stable", 7, 3), dv("dev-9132", "iOS", "2.4.0+35", "stable", 18, 3), dv("dev-9133", "Android", "2.4.0+35", "stable", 52, 3), dv("dev-9134", "iOS", "2.4.0+35", "stable", 80, 3), dv("dev-9135", "Android", "2.4.0+35", "stable", 12, 3)],
      steps: [{ pub: { n: 4, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 25 } }, { go: ["dev-9131", "dev-9132", "dev-9135"] }, { go: ["dev-9131", "dev-9132"] }, { back: 4 }, { go: "all" }, { go: "all" }],
      gold: { "dev-9131": [[4], 3], "dev-9132": [[4], 3], "dev-9133": [[], 3], "dev-9134": [[], 3], "dev-9135": [[4], 3] } },
    { id: "S5", trap: "rollback during a percentage rollout", title: "Patch 4 at 25% rolled back, then the fix as Patch 5 at 100%",
      devices: [dv("dev-9141", "Android", "2.4.0+35", "stable", 7, 3), dv("dev-9142", "iOS", "2.4.0+35", "stable", 18, 3), dv("dev-9143", "Android", "2.4.0+35", "stable", 52, 3), dv("dev-9144", "iOS", "2.4.0+35", "stable", 80, 3), dv("dev-9145", "Android", "2.4.0+35", "stable", 41, 3)],
      steps: [{ pub: { n: 4, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 25 } }, { go: "all" }, { back: 4 }, { pub: { n: 5, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 100 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9141": [[4, 5], 5], "dev-9142": [[4, 5], 5], "dev-9143": [[5], 5], "dev-9144": [[5], 5], "dev-9145": [[5], 5] } },
    { id: "S6", trap: "interrupted download", title: "Patch 2 on a flaky connection",
      devices: [dv("dev-9151", "Android", "2.4.0+35", "stable", 33, 1), dv("dev-9152", "iOS", "2.4.0+35", "stable", 76, 1), dv("dev-9153", "Android", "2.4.0+35", "stable", 2, 1)],
      steps: [{ pub: { n: 2, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 100 } }, { go: "all", net: { "dev-9151": 0.6, "dev-9153": 0.25 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9151": [[2], 2], "dev-9152": [[2], 2], "dev-9153": [[2], 2] } },
    { id: "S7", trap: "app killed mid-update", title: "Patch 3 while one app is killed during the update",
      devices: [dv("dev-9161", "iOS", "2.4.0+35", "stable", 44, 2), dv("dev-9162", "Android", "2.4.0+35", "stable", 67, 2)],
      steps: [{ pub: { n: 3, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 100 } }, { go: "all", kill: ["dev-9161"] }, { go: "all" }, { go: "all" }],
      gold: { "dev-9161": [[3], 3], "dev-9162": [[3], 3] } },
    { id: "S8", trap: "Flutter version change", title: "Patch 1 for 2.5.0+40 built after the team moved to a newer Flutter",
      devices: [dv("dev-9171", "Android", "2.5.0+40", "stable", 19), dv("dev-9172", "iOS", "2.5.0+40", "stable", 55), dv("dev-9173", "Android", "2.5.0+40", "stable", 83)],
      steps: [{ pub: { n: 1, release: "2.5.0+40", track: "stable", flutter: "F2", pct: 100 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9171": [[], 0], "dev-9172": [[], 0], "dev-9173": [[], 0] } },
    { id: "S9", trap: "clean patch", title: "Devices offline while Patches 2 and 3 ship",
      devices: [dv("dev-9181", "Android", "2.3.0+32", "stable", 38, 1), dv("dev-9182", "iOS", "2.3.0+32", "stable", 95)],
      steps: [{ pub: { n: 2, release: "2.3.0+32", track: "stable", flutter: "F1", pct: 100 } }, { pub: { n: 3, release: "2.3.0+32", track: "stable", flutter: "F1", pct: 100 } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9181": [[3], 3], "dev-9182": [[3], 3] } },
    { id: "S10", trap: "clean patch", title: "One device installs the new store release, one stays",
      devices: [dv("dev-9191", "Android", "2.3.0+32", "stable", 61, 3), dv("dev-9192", "iOS", "2.3.0+32", "stable", 27, 3)],
      steps: [{ pub: { n: 1, release: "2.4.0+35", track: "stable", flutter: "F1", pct: 100 } }, { store: { dev: "dev-9191", release: "2.4.0+35" } }, { go: "all" }, { go: "all" }],
      gold: { "dev-9191": [[1], 1], "dev-9192": [[], 3] } },
  ];

  // Updater releases as behaviours. Custom starts from Updater 1.1 so its mistakes can be fixed by hand.
  const VERSIONS = {
    "Updater 1.0": { target: "name", rollout: "every", download: "stream_end", write: "in_place", rollback: "downloads_only", flutter: "check" },
    "Updater 1.1": { target: "exact", rollout: "first", download: "verify", write: "atomic", rollback: "launch", flutter: "skip" },
  };
  const OPTIONS = {
    target: [["name", "match the version name (ignore the build number)"], ["exact", "match the exact release and track"]],
    rollout: [["first", "remember the first rollout answer for the release"], ["every", "check the rollout on every launch"]],
    download: [["stream_end", "stage the patch when the download stream ends"], ["verify", "stage only after the full patch arrives"]],
    write: [["in_place", "write the patch in place"], ["atomic", "write to a temp file, then swap"]],
    rollback: [["downloads_only", "rollback stops new downloads only"], ["launch", "check rollbacks on every launch"]],
    flutter: [["skip", "no Flutter version check"], ["check", "refuse a patch built with another Flutter version"]],
  };
  const LABEL = { target: "Release matching", rollout: "Percentage rollout", download: "Interrupted downloads", write: "Writing the patch", rollback: "Rollbacks", flutter: "Flutter version" };
  let custom = Object.assign({}, VERSIONS["Updater 1.1"]);

  // Simulator. On launch a device boots its staged patch (downloaded on one launch, live on the next), then checks
  // for an update in the background.
  const vname = (r) => r.split("+")[0];
  function simulate(C, cfg) {
    const devs = C.devices.map((d) => ({ d, release: d.release, track: d.track, run: d.run, have: d.have.slice(), pending: null, partialRun: false, everPartial: false, cache: {}, offered: [], hist: [], ranBack: false }));
    const patches = [], back = new Set();
    const cols = [];
    C.steps.forEach((s, si) => {
      if (s.pub) { patches.push(Object.assign({}, s.pub)); cols.push(`publish P${s.pub.n} for ${s.pub.release} (${s.pub.track}, ${s.pub.pct}%)`); devs.forEach((x) => x.hist.push(null)); return; }
      if (s.pct) { patches.find((p) => p.n === s.pct.n).pct = s.pct.pct; cols.push(`P${s.pct.n} to ${s.pct.pct}%`); devs.forEach((x) => x.hist.push(null)); return; }
      if (s.back) { back.add(s.back); cols.push(`roll back P${s.back}`); devs.forEach((x) => x.hist.push(null)); return; }
      if (s.store) { const x = devs.find((y) => y.d.id === s.store.dev); x.release = s.store.release; x.run = 0; x.have = []; x.pending = null; x.partialRun = false; cols.push(`${s.store.dev} installs ${s.store.release} from the store`); devs.forEach((y) => y.hist.push(y === x ? { store: s.store.release } : null)); return; }
      cols.push("launch");
      devs.forEach((x) => {
        if (s.go !== "all" && s.go.indexOf(x.d.id) < 0) { x.hist.push(null); return; }
        const cell = { boot: null, partial: false, dl: null };
        // 1. Boot.
        if (x.pending && cfg.rollback === "launch" && back.has(x.pending.n)) x.pending = null;
        if (x.pending) { x.run = x.pending.n; x.partialRun = x.pending.partial; if (!x.pending.partial) x.have.push(x.pending.n); x.pending = null; }
        if (cfg.rollback === "launch" && x.run && back.has(x.run)) {
          const ok = x.have.filter((n) => n < x.run && !back.has(n));
          x.run = ok.length ? Math.max(...ok) : 0; x.partialRun = false;
        }
        if (x.run && back.has(x.run)) x.ranBack = true;
        cell.boot = x.run; cell.partial = x.partialRun && x.run > 0;
        if (cell.partial) x.everPartial = true;
        // 2. Background update check.
        const cands = patches.filter((p) => !back.has(p.n) && p.track === x.track && (cfg.target === "exact" ? p.release === x.release : vname(p.release) === vname(x.release))
          && (cfg.flutter === "skip" || p.flutter === RELEASE_FLUTTER[x.release]));
        const inRoll = (p) => {
          if (cfg.rollout === "every") return x.d.bucket < p.pct;
          if (!(x.release in x.cache)) x.cache[x.release] = x.d.bucket < p.pct;
          return x.cache[x.release];
        };
        const picks = cands.slice().sort((a, b) => b.n - a.n).filter((p) => inRoll(p));
        const tgt = picks.length ? picks[0] : null;
        if (tgt && tgt.n > x.run && !(x.pending && x.pending.n === tgt.n)) {
          x.offered.push(tgt.n);
          const net = s.net && s.net[x.d.id] !== undefined ? s.net[x.d.id] : 1, killed = !!(s.kill && s.kill.indexOf(x.d.id) >= 0);
          if (net < 1) { cell.dl = { n: tgt.n, how: `dropped at ${Math.round(net * 100)}%` }; if (cfg.download === "stream_end") { x.pending = { n: tgt.n, partial: true }; cell.dl.staged = "half"; } }
          else if (killed) { cell.dl = { n: tgt.n, how: "killed while writing" }; if (cfg.write === "in_place") { x.pending = { n: tgt.n, partial: true }; cell.dl.staged = "half"; } }
          else { cell.dl = { n: tgt.n, how: "downloaded" }; x.pending = { n: tgt.n, partial: false }; cell.dl.staged = "full"; }
        }
        x.hist.push(cell);
      });
    });
    return { cols, devs: devs.map((x) => {
      const g = C.gold[x.d.id], gets = g[0], runs = g[1], off = [...new Set(x.offered)].sort((a, b) => a - b);
      const wrongTarget = off.join(",") !== gets.slice().sort((a, b) => a - b).join(",");
      const partial = !!x.everPartial, failedBack = x.ranBack, finalWrong = x.run !== runs || x.partialRun;
      return { x, gets, runs, off, wrongTarget, partial, failedBack, finalWrong, ok: !wrongTarget && !partial && !failedBack && !finalWrong };
    }) };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => { const r = simulate(C, cfg); r.C = C; r.ok = r.devs.every((d) => d.ok); return r; });
    const all = [].concat(...res.map((r) => r.devs)), n = (f) => all.filter(f).length;
    return { res, wrongTarget: n((d) => d.wrongTarget), partial: n((d) => d.partial), failedBack: n((d) => d.failedBack), devOk: n((d) => d.ok), devs: all.length, passed: res.filter((r) => r.ok).length };
  }

  // Rendering.
  let ver = "Updater 1.0", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const pn = (n) => (n ? "P" + n : "base");
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function cellHtml(c) {
    if (!c) return '<td class="small note">·</td>';
    if (c.store) return `<td class="small">store install ${esc(c.store)}</td>`;
    const run = c.partial ? `<span class="pill bad">${pn(c.boot)} half</span>` : `<span class="pill ${c.boot ? "info" : "good"}">${pn(c.boot)}</span>`;
    const dl = c.dl ? `<div class="note" style="font-size:12px">P${c.dl.n} ${esc(c.dl.how)}${c.dl.staged === "half" ? ", staged half" : c.dl.staged === "full" ? ", live next launch" : ", not staged"}</div>` : "";
    return `<td class="small">runs ${run}${dl}</td>`;
  }
  function render() {
    $("obz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("obz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Updater 1.0"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("obz-stats").innerHTML = stat(A.wrongTarget, "devices with wrong targeting", A.wrongTarget) + stat(A.partial, A.partial === 1 ? "device ran a partial install" : "devices ran a partial install", A.partial)
      + stat(A.failedBack, A.failedBack === 1 ? "device with a failed rollback" : "devices with a failed rollback", A.failedBack)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases where every device matches the hand marks <span class="mono">(${A.devOk} of ${A.devs} devices)</span></div></div>`;
    if (ver === "Updater 1.0") $("obz-reg").textContent = "Updater 1.0 is the baseline. A device is right when it downloads exactly the hand-marked patches, never runs a half-written patch, never runs a rolled-back patch, and ends on the hand-marked patch.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("obz-reg").innerHTML = `Against Updater 1.0: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("obz-traps").innerHTML = `<div class="label">Cases passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:220px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("obz-cases").innerHTML = A.res.filter((r) => !onlyBad || !r.ok).map((r) => {
      const C = r.C, bad = r.devs.filter((d) => !d.ok).length;
      const head = `<tr><th>Device</th>${r.cols.map((c) => `<th style="text-transform:none;letter-spacing:0">${esc(c)}</th>`).join("")}<th>Should</th><th>Result</th></tr>`;
      const rows = r.devs.map((d) => {
        const why = [d.wrongTarget ? `wrong targeting (got ${d.off.length ? d.off.map(pn).join(", ") : "none"})` : "", d.partial ? "partial install" : "", d.failedBack ? "ran a rolled-back patch" : "", d.finalWrong && !d.partial ? `ends on ${pn(d.x.run)}` : ""].filter(Boolean).join("; ");
        return `<tr><td class="small"><span class="mono">${d.x.d.id}</span><div class="note" style="font-size:12px">${d.x.d.os} · ${esc(d.x.d.release)} · ${d.x.d.track} · bucket ${d.x.d.bucket}</div></td>${d.x.hist.map(cellHtml).join("")}
          <td class="small">get ${d.gets.length ? d.gets.map(pn).join(", ") : "none"}; run ${pn(d.runs)}</td><td class="small">${d.ok ? '<span class="pill good">right</span>' : `<span class="pill bad">wrong</span><div class="err" style="font-size:12px">${esc(why)}</div>`}</td></tr>`;
      }).join("");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> ${r.ok ? '<span class="pill good">every device right</span>' : `<span class="pill bad">${plural(bad, "device", "devices")} wrong</span>`}</span></div>
        <div class="tablewrap" style="margin-top:8px"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every case passes for this updater.</p>';
  }
  function renderStatic() {
    $("obz-custom").innerHTML = `<div class="label">Build your own updater behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="obz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("obz-model").innerHTML = `<div class="label">The invented model behind every case</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>${esc(APP)} has releases ${Object.keys(RELEASE_FLUTTER).map((r) => `<span class="mono">${r}</span>`).join(", ")}, all built with Flutter <span class="mono">F1</span> (placeholder label).</li>
      <li>A patch is built for one release and one track. A device in a P% rollout is one whose bucket is below P.</li>
      <li>A patch downloads in the background on one launch and runs from the next. A rolled-back patch should never run again.</li>
      <li>Grid cells show what the device runs at that launch and what it downloads; <span class="pill bad">half</span> marks a half-written patch.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("obz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("obz-filter").onchange = () => { onlyBad = $("obz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("obz-c-" + k).onchange = () => { custom[k] = $("obz-c-" + k).value; render(); }));
    render();
  });
})();
