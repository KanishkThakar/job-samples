/* Resume state tests (demo). Six scripted Linux and Windows computers with open apps, browser tabs, half-filled forms,
   a dialog, clipboard contents and background jobs. Each is stopped and resumed by two simulated resume releases,
   ten runs each; a checker compares every item with the state before the stop and records time to first frame and to
   a usable screen. The computers, apps, pages and both resume strategies are simulated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const W = (app, title, x, y, w, h, extra) => ({ app, title, x, y, w, h, ...(extra || {}) });
  const T = (url, scrollY, extra) => ({ url, scrollY, ...(extra || {}) });
  const J = (name, kind, progress) => ({ name, kind, status: "running", progress, restarts: 0 });
  // State of each computer just before the stop. focus = title of the focused window. memGB = memory in use.
  const SCEN = [
    { id: "L1", os: "Linux", title: "Editor with unsaved text, terminal running a job", memGB: 1.4, stopMin: 10,
      state: { windows: [W("Text editor", "notes.md", 80, 60, 1100, 700, { unsaved: "Q3 summary draft: revenue table pending, check row 14" }), W("Terminal", "build", 640, 420, 900, 500)], focus: "notes.md", tabs: [], dialogs: [], clipboard: "ACC-9041-7781", jobs: [J("render-thumbs (CPU)", "cpu", 0.46)] } },
    { id: "L2", os: "Linux", title: "Browser: half-filled form in a background tab", memGB: 2.1, stopMin: 10,
      state: { windows: [W("Browser", "Inbox", 0, 0, 1440, 900)], focus: "Inbox", tabs: [T("https://docs.example/setup", 1200), T("https://forms.example/expense", 640, { form: { amount: "1284.50", project: "9-OPS", note: "taxi + hotel" } }), T("https://mail.example/inbox", 0, { active: true })], dialogs: [], clipboard: "9-OPS", jobs: [] } },
    { id: "L3", os: "Linux", title: "Long download and a file indexer", memGB: 1.0, stopMin: 10,
      state: { windows: [W("File manager", "~/data", 120, 90, 960, 640)], focus: "~/data", tabs: [], dialogs: [], clipboard: "", jobs: [J("fetch dataset.tar (network)", "net", 0.62), J("index files (CPU)", "cpu", 0.3)] } },
    { id: "W1", os: "Windows", title: "Spreadsheet with unsaved edits, copied range", memGB: 2.6, stopMin: 10,
      state: { windows: [W("Spreadsheet", "budget.xlsx", 40, 40, 1280, 820, { unsaved: "B4=12000; C9==SUM(C2:C8)" }), W("Text editor", "todo.txt", 900, 500, 500, 400)], focus: "budget.xlsx", tabs: [], dialogs: [], clipboard: "4200\t3900\t5100", jobs: [] } },
    { id: "W2", os: "Windows", title: "Browser: form in the active tab, print dialog open", memGB: 3.0, stopMin: 10,
      state: { windows: [W("Browser", "Lead 9042", 0, 0, 1536, 864)], focus: "Lead 9042", tabs: [T("https://crm.example/lead/9042", 300, { active: true, form: { name: "Test Lead 9042", phone: "555-0142", stage: "Qualified" } }), T("https://calendar.example/week", 400)], dialogs: ["Print"], clipboard: "555-0142", jobs: [] } },
    { id: "W3", os: "Windows", title: "Build job and an artifact upload", memGB: 1.8, stopMin: 10,
      state: { windows: [W("Terminal", "build.ps1", 60, 60, 1000, 600)], focus: "build.ps1", tabs: [], dialogs: [], clipboard: "C:\\work\\out\\app.zip", jobs: [J("build solution (CPU)", "cpu", 0.71), J("upload artifacts (network)", "net", 0.15)] } },
  ];
  // Two simulated resume strategies. Each returns the state after resume and the time to first frame and to a usable screen.
  const RELEASES = {
    "Resume v1: disk snapshot + app relaunch (simulated)": (sc, r) => {
      const s = clone(sc.state), j = () => 0.85 + 0.3 * r();
      s.windows.forEach((w) => delete w.unsaved);                                  // unsaved buffers live in memory only
      s.focus = s.windows.length ? s.windows[s.windows.length - 1].title : null;   // last relaunched app takes focus
      s.tabs.forEach((t) => { if (!t.active) { t.scrollY = 0; delete t.form; } });  // session restore reloads background tabs
      s.dialogs = []; s.clipboard = "";
      s.jobs.forEach((b) => { b.progress = 0; b.restarts = 1; });                   // jobs start again from the beginning
      const boot = (sc.os === "Linux" ? 12 : 26) * j(), apps = s.windows.length * 1.8 * j() + s.tabs.length * 0.9 * j();
      return { state: s, first_frame: "desktop while apps relaunch", first_frame_s: +boot.toFixed(1), usable_s: +(boot + apps).toFixed(1) };
    },
    "Resume v2: memory snapshot (simulated)": (sc, r) => {
      const s = clone(sc.state), j = () => 0.85 + 0.3 * r();
      s.jobs.forEach((b) => { if (b.kind === "net" && sc.stopMin * 60 > 60) { b.status = "failed: connection reset"; } }); // peer dropped the idle connection
      const first = 1.2 * j(), pages = (sc.memGB * 1024) / ((sc.os === "Linux" ? 600 : 380) * j());               // last frame shows at once; input waits for memory
      return { state: s, first_frame: "last frame before the stop", first_frame_s: +first.toFixed(1), usable_s: +(first + pages + 0.5).toFixed(1) };
    },
  };
  const RUNS = 10;
  function runAll(fn, seed) { const r = rng(seed); return Object.fromEntries(SCEN.map((sc) => [sc.id, Array.from({ length: RUNS }, () => fn(sc, r))])); }
  const OUT = Object.fromEntries(Object.entries(RELEASES).map(([n, f], i) => [n, runAll(f, 77 + i)]));

  // Checker: compares the state after resume with the state before the stop. Knows nothing about how resume works.
  function check(before, after) {
    const items = [], add = (type, what, ok, why) => items.push({ type, what, ok, why: ok ? "" : why });
    after = after || {};
    for (const w of before.windows) {
      const a = (after.windows || []).find((x) => x.app === w.app && x.title === w.title);
      add("window", `${w.app} "${w.title}" at ${w.x},${w.y} ${w.w}×${w.h}`, !!a && ["x", "y", "w", "h"].every((k) => Math.abs(a[k] - w[k]) <= 4), a ? "moved or resized" : "not open");
      if (w.unsaved) add("unsaved text", `${w.title}: ${w.unsaved.length} unsaved characters`, !!a && a.unsaved === w.unsaved, a && a.unsaved ? "text differs" : "lost");
    }
    if (before.windows.length > 1) add("focus", `focus on "${before.focus}"`, after.focus === before.focus, `focus on "${after.focus}"`);
    for (const t of before.tabs) {
      const a = (after.tabs || []).find((x) => x.url === t.url);
      add("tab", `${t.url}${t.scrollY ? ` scrolled to ${t.scrollY}px` : ""}`, !!a && Math.abs((a.scrollY || 0) - t.scrollY) <= 50, a ? `scrolled to ${a.scrollY || 0}px` : "tab missing");
      for (const [k, v] of Object.entries(t.form || {})) add("form field", `${new URL(t.url).pathname} ${k} = "${v}"`, !!a && !!a.form && a.form[k] === v, a && a.form && a.form[k] !== undefined ? `"${a.form[k]}"` : "empty after reload");
    }
    for (const d of before.dialogs) add("dialog", `${d} dialog open`, (after.dialogs || []).includes(d), "closed");
    if (before.clipboard) add("clipboard", `clipboard "${before.clipboard.replace(/\t/g, "⇥")}"`, after.clipboard === before.clipboard, after.clipboard ? "different" : "empty");
    for (const b of before.jobs) {
      const a = (after.jobs || []).find((x) => x.name === b.name);
      const ok = !!a && a.status === "running" && a.progress >= b.progress && !a.restarts;
      add("background job", `${b.name} running from ${Math.round(b.progress * 100)}%`, ok, !a ? "gone" : a.status !== "running" ? a.status : a.restarts ? `restarted at ${Math.round(a.progress * 100)}%, work repeated` : "went backwards");
    }
    return items;
  }
  const q = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  function summarise(out) {
    const per = SCEN.map((sc) => {
      const runs = out[sc.id] || []; const checks = runs.map((r) => check(sc.state, r.state));
      const items = checks[0] || check(sc.state, null), allOk = items.map((_, i) => checks.length && checks.every((c) => c[i] && c[i].ok));
      return { sc, items, allOk, ff: runs.map((r) => +r.first_frame_s), us: runs.map((r) => +r.usable_s), stale: runs.some((r) => /before the stop/.test(r.first_frame || "")) };
    });
    const types = {}; per.forEach((p) => p.items.forEach((it, i) => { types[it.type] = types[it.type] || { n: 0, ok: 0 }; types[it.type].n++; if (p.allOk[i]) types[it.type].ok++; }));
    return { per, types, n: per.reduce((a, p) => a + p.items.length, 0), ok: per.reduce((a, p) => a + p.allOk.filter(Boolean).length, 0) };
  }
  const COLS = ["#c08a2c", "#2f5bea", "#a15fb0"];
  function chart(sums) {
    const names = Object.keys(sums), Wd = 720, rowH = 22, L = 40, top = 8, H = top + SCEN.length * (names.length * rowH + 10) + 24;
    const mx = Math.max(...names.flatMap((n) => sums[n].per.map((p) => p.us.length ? q(p.us, 0.9) : 0))) * 1.05 || 1, x = (v) => L + (v / mx) * (Wd - L - 20);
    let s = `<svg viewBox="0 0 ${Wd} ${H}" width="100%" role="img" aria-label="Time to first frame and to a usable screen">`, y = top;
    for (const sc of SCEN) {
      s += `<text x="0" y="${y + rowH}" font-size="12" font-weight="600" fill="#17181c">${sc.id}</text>`;
      names.forEach((n, i) => { const p = sums[n].per.find((z) => z.sc.id === sc.id); if (!p.us.length) { y += rowH; return; } const ff = median(p.ff), us = median(p.us), c = COLS[i % COLS.length];
        s += `<rect x="${x(0)}" y="${y + 3}" width="${x(ff) - x(0)}" height="${rowH - 8}" fill="${c}" opacity="0.35"/><rect x="${x(ff)}" y="${y + 3}" width="${Math.max(1, x(us) - x(ff))}" height="${rowH - 8}" fill="${c}"/>
          <line x1="${x(q(p.us, 0.9))}" x2="${x(q(p.us, 0.9))}" y1="${y + 1}" y2="${y + rowH - 3}" stroke="#17181c"/><text x="${x(q(p.us, 0.9)) + 4}" y="${y + rowH - 7}" font-size="11" fill="#5d6170">${us.toFixed(1)} s</text>`; y += rowH; });
      y += 10;
    }
    for (let v = 0; v <= mx; v += 10) s += `<text x="${x(v)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#5d6170">${v}s</text>`;
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:10px;background:${COLS[i % COLS.length]}"></span> ${esc(n.split(":")[0])}</span>`).join("")}<span class="note">Pale part: to first frame. Solid part: first frame to usable screen (median). Tick: 90th percentile of ${RUNS} runs.</span></div>`;
  }
  let cur = Object.keys(OUT)[0], own = null;
  function render() {
    const out = cur === "__own" ? own || {} : OUT[cur], s = summarise(out), sums = Object.fromEntries(Object.keys(OUT).map((n) => [n, summarise(OUT[n])]));
    if (cur === "__own") sums["Your output"] = s;
    document.getElementById("og-tabs").innerHTML = Object.keys(OUT).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n.split(":")[0])}</button>`).join("");
    document.querySelectorAll("#og-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = clone(OUT[Object.keys(OUT)[0]]); document.getElementById("og-ta").value = JSON.stringify(cur === "__own" ? own : OUT[cur], null, 1); render(); }));
    const all = s.per.flatMap((p) => p.us), stale = s.per.filter((p) => p.us.length).map((p) => (p.stale ? median(p.us) - median(p.ff) : 0));
    document.getElementById("og-stats").innerHTML = `<p class="small" style="margin:0 0 10px">${esc(cur === "__own" ? "Your output" : cur)}</p><div class="grid3">
      <div class="card"><div class="label">Items back in every run</div><div class="stat" style="color:${s.ok < s.n ? "var(--bad)" : "var(--good)"}">${s.ok}/${s.n}</div><div class="note">Across ${SCEN.length} computers × ${RUNS} stop-and-resume runs.</div></div>
      <div class="card"><div class="label">Time to a usable screen</div><div class="stat">${all.length ? median(all).toFixed(1) : "-"} <small>s median · p90 ${all.length ? q(all, 0.9).toFixed(1) : "-"} s</small></div><div class="note">From resume until the screen matches and takes input.</div></div>
      <div class="card"><div class="label">Old screen shown before input works</div><div class="stat" style="color:${stale.some((v) => v > 0) ? "var(--warn)" : "inherit"}">${stale.length ? Math.max(...stale).toFixed(1) : "-"} <small>s, worst computer (median)</small></div><div class="note">Time the last frame from before the stop is on screen while input does not work yet. An agent that acts on the first frame acts on a screen that is not live.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">By item type</div>${Object.entries(s.types).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span>${t}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    document.getElementById("og-scen").innerHTML = `<div class="grid2" style="margin-top:14px">${s.per.map((p) => `<div class="card"><div class="label">${p.sc.id} · ${p.sc.os} · stopped ${p.sc.stopMin} min</div><b>${esc(p.sc.title)}</b>${p.items.map((it, i) => `<div class="small" style="margin:4px 0"><span class="pill ${p.allOk[i] ? "good" : "bad"}">${p.allOk[i] ? "back" : "lost"}</span> <span class="note">${it.type}:</span> ${esc(it.what)}${p.allOk[i] ? "" : ` <span class="note">(${esc(it.why)})</span>`}</div>`).join("")}</div>`).join("")}</div>`;
    document.getElementById("og-chart").innerHTML = chart(sums);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("og-ta").value = JSON.stringify(OUT[cur], null, 1);
    document.getElementById("og-go").onclick = () => { try { own = JSON.parse(document.getElementById("og-ta").value); cur = "__own"; document.getElementById("og-msg").textContent = ""; render(); } catch (e) { document.getElementById("og-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("og-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ scenarios: SCEN, runs: OUT }, null, 1)], { type: "application/json" })); a.download = "orgo-resume-state-tests.json"; a.click(); };
    render();
  });
})();
