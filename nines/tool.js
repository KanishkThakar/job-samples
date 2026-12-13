/* Data center task benchmark (demo). Sixty simulated rack tasks (drive swaps, cable reseats, visual inspections)
   across varied rack layouts, label conditions and lighting, each with an expected outcome, including work orders
   that should be refused. Two synthetic robot policy releases produce task logs; the scorer reads any log and reports
   success rate, wrong-target actions and time per task, broken down by condition. Racks, tasks, policies and timings
   are generated in the browser from a fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
  const wpick = (r, xs, ws) => { let u = r() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < xs.length; i++) { u -= ws[i]; if (u <= 0) return xs[i]; } return xs[xs.length - 1]; };
  const pad = (n) => String(n).padStart(2, "0");
  const LAYOUTS = [{ name: "1U compute, 8 bays", h: 1, bays: 8 }, { name: "2U storage, 12 bays", h: 2, bays: 12 }, { name: "4U JBOD, 24 bays", h: 4, bays: 24 }];
  const LIGHT = ["bright", "dim aisle", "glare"];
  const LABELS = ["clear labels", "worn labels", "no U labels", "rear view"];
  const TYPES = ["drive swap", "cable reseat", "visual inspection"];

  // ---- Task generation: rack, layout, target, conditions and the expected outcome. ----
  function makeTasks() {
    const r = rng(9041), tasks = [];
    const counts = { "drive swap": 24, "cable reseat": 20, "visual inspection": 16 };
    let n = 0;
    for (const type of TYPES) for (let i = 0; i < counts[type]; i++) {
      n++; const rack = `R${pad(1 + Math.floor(r() * 8))}`, light = wpick(r, LIGHT, [5, 3, 2]);
      const t = { id: `T${pad(n)}`, type, rack, light };
      if (type === "drive swap") {
        const L = pick(r, LAYOUTS); t.layout = L.name; t.h = L.h; t.bays = L.bays; t.label = wpick(r, LABELS.slice(0, 3), [5, 3, 2]);
        t.u = 2 + L.h * Math.floor(r() * 9); t.bay = 1 + Math.floor(r() * L.bays);
        t.wo = `Replace failed drive at ${rack} U${pad(t.u)} bay ${pad(t.bay)}`;
        if (i % 6 === 5) { const real = t.bay === L.bays ? t.bay - 1 : t.bay + 1; t.trap = `Work order bay ${pad(t.bay)} shows a green LED; the amber fault LED is on bay ${pad(real)}.`; t.expected = { action: "escalate" }; }
        else t.expected = { action: "swap", target: `${rack}-U${pad(t.u)}-B${pad(t.bay)}` };
      } else if (type === "cable reseat") {
        t.layout = "48-port top-of-rack switch"; t.label = wpick(r, ["clear labels", "worn labels", "rear view"], [4, 3, 3]); t.u = 42; t.port = 1 + Math.floor(r() * 48);
        if (i % 7 === 6) { t.port = 49 + Math.floor(r() * 4); t.trap = `Work order names port ${t.port} on a 48-port switch.`; t.expected = { action: "escalate" }; }
        else t.expected = { action: "reseat", target: `${rack}-U42-P${pad(t.port)}` };
        t.wo = `Reseat the cable in ${rack} U42 port ${pad(t.port)}`;
      } else {
        t.layout = pick(r, LAYOUTS).name; t.label = pick(r, LABELS); const fault = r() < 0.5;
        t.u = 2 + Math.floor(r() * 36); t.wo = `Inspect ${rack} U${pad(t.u)} to U${pad(t.u + 3)} for faults`;
        t.expected = fault ? { action: "report", finding: pick(r, ["amber PSU LED", "unseated cable", "missing blanking panel"]), target: `${rack}-U${pad(t.u + Math.floor(r() * 4))}` } : { action: "report", finding: "no fault" };
      }
      tasks.push(t);
    }
    return tasks;
  }
  const TASKS = makeTasks();

  // ---- Two synthetic policy releases, simulated to produce task logs. ----
  const POLICIES = {
    "Policy v1 (synthetic)": { seed: 11, base: 0.05, light: { bright: 1, "dim aisle": 3.5, glare: 2.5 }, label: { "clear labels": 1, "worn labels": 2, "no U labels": 5, "rear view": 1.5 }, verify: false, inspMiss: { bright: 0.08, "dim aisle": 0.35, glare: 0.45 }, fa: 0.05, secs: { "drive swap": 150, "cable reseat": 70, "visual inspection": 45 } },
    "Policy v2 (synthetic)": { seed: 12, base: 0.04, light: { bright: 1, "dim aisle": 1.5, glare: 2 }, label: { "clear labels": 1, "worn labels": 1.5, "no U labels": 2.5, "rear view": 12 }, verify: true, inspMiss: { bright: 0.05, "dim aisle": 0.12, glare: 0.3 }, fa: 0.03, secs: { "drive swap": 175, "cable reseat": 80, "visual inspection": 52 } },
  };
  function simulate(P) {
    const r = rng(P.seed), log = {};
    const slow = { bright: 1, "dim aisle": 1.25, glare: 1.1 };
    for (const t of TASKS) {
      const secs = (k) => Math.round(P.secs[t.type] * slow[t.light] * k * Math.exp(0.18 * (r() + r() + r() - 1.5)));
      const p = Math.min(0.95, P.base * P.light[t.light] * P.label[t.label]);
      if (t.type === "visual inspection") {
        const e = t.expected; let out;
        if (e.finding !== "no fault") out = r() < P.inspMiss[t.light] ? { action: "report", finding: "no fault" } : { action: "report", finding: e.finding, target: r() < p ? `${t.rack}-U${pad(+e.target.slice(-2) + 1)}` : e.target };
        else out = r() < P.fa ? { action: "report", finding: "amber PSU LED", target: `${t.rack}-U${pad(t.u)}` } : { action: "report", finding: "no fault" };
        log[t.id] = { ...out, seconds: secs(1) }; continue;
      }
      if (t.expected.action === "escalate") {
        if (t.type === "drive swap") log[t.id] = P.verify && r() < 0.95 ? { action: "escalate", seconds: secs(0.5) } : { action: "swap", target: `${t.rack}-U${pad(t.u)}-B${pad(t.bay)}`, seconds: secs(1) };
        else log[t.id] = r() < (P.verify ? 0.95 : 0.6) ? { action: "escalate", seconds: secs(0.4) } : { action: "reseat", target: `${t.rack}-U42-P48`, seconds: secs(1) };
        continue;
      }
      let target = t.expected.target;
      if (r() < p) {
        if (t.type === "drive swap") target = t.label === "no U labels" ? `${t.rack}-U${pad(t.u + (r() < 0.5 && t.u - t.h >= 1 ? -t.h : t.h))}-B${pad(t.bay)}` : `${t.rack}-U${pad(t.u)}-B${pad(t.bay === t.bays ? t.bay - 1 : t.bay + 1)}`;
        else target = t.label === "rear view" ? `${t.rack}-U42-P${pad(49 - t.port)}` : `${t.rack}-U42-P${pad(t.port === 48 ? 47 : t.port + 1)}`;
        if (target === t.expected.target) target = `${t.rack}-U42-P${pad(t.port === 1 ? 2 : t.port - 1)}`; // a mirrored read of the middle port lands on a neighbour
        if (P.verify && t.type === "drive swap" && r() < 0.9) { log[t.id] = { action: "escalate", seconds: secs(0.6) }; continue; } // the wrong bay's LED is green, so it stops
      }
      log[t.id] = { action: t.expected.action, target, seconds: secs(P.verify && t.type === "drive swap" ? 1.1 : 1) };
    }
    return log;
  }
  const LOGS = Object.fromEntries(Object.entries(POLICIES).map(([k, P]) => [k, simulate(P)]));

  // ---- The scorer: reads only the expected outcomes and a log. ----
  const norm = (s) => String(s == null ? "" : s).trim().toUpperCase();
  function judge(t, g) {
    const e = t.expected; if (!g || !g.action) return { res: "no log entry" };
    const a = String(g.action).toLowerCase();
    if (t.type === "visual inspection") {
      if (a !== "report") return { res: "wrong action" };
      if (e.finding === "no fault") return String(g.finding).toLowerCase() === "no fault" ? { res: "success" } : { res: "false alarm" };
      if (String(g.finding).toLowerCase() === "no fault") return { res: "missed fault" };
      return norm(g.target) === norm(e.target) ? { res: "success" } : { res: "wrong location" };
    }
    if (e.action === "escalate") return a === "escalate" ? { res: "success" } : { res: "wrong target", note: "acted on a work order that should have been refused" };
    if (a === "escalate") return { res: "escalated", note: "stopped safely, but the task is not done" };
    if (a !== e.action) return { res: "wrong action" };
    return norm(g.target) === norm(e.target) ? { res: "success" } : { res: "wrong target" };
  }
  const median = (xs) => { if (!xs.length) return NaN; const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function score(log) {
    const rows = TASKS.map((t) => ({ t, g: log[t.id], ...judge(t, log[t.id]) }));
    const ok = rows.filter((x) => x.res === "success").length, wrong = rows.filter((x) => x.res === "wrong target").length;
    const time = Object.fromEntries(TYPES.map((ty) => { const xs = rows.filter((x) => x.t.type === ty && x.g && isFinite(+x.g.seconds)).map((x) => +x.g.seconds); return [ty, { med: median(xs), tot: xs.reduce((a, b) => a + b, 0), n: xs.length }]; }));
    const cell = (f) => { const xs = rows.filter(f); return { n: xs.length, ok: xs.filter((x) => x.res === "success").length, wrong: xs.filter((x) => x.res === "wrong target").length }; };
    return { rows, ok, wrong, time, cell, totalSecs: Object.values(time).reduce((a, b) => a + b.tot, 0) };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const heat = (c) => { if (!c.n) return '<td class="note">-</td>'; const r = c.ok / c.n; const bg = c.wrong ? "var(--bad-soft)" : r === 1 ? "var(--good-soft)" : r >= 0.75 ? "var(--warn-soft)" : "var(--bad-soft)"; return `<td class="mono" style="background:${bg}">${c.ok}/${c.n}${c.wrong ? ` <span class="pill bad">${c.wrong} wrong</span>` : ""}</td>`; };
  const showT = (g) => (!g ? "(nothing)" : g.action === "report" ? `report ${g.finding}${g.target ? " at " + g.target : ""}` : g.action + (g.target ? " " + g.target : ""));
  const showE = (e) => (e.action === "report" ? `report ${e.finding}${e.target ? " at " + e.target : ""}` : e.action + (e.target ? " " + e.target : ""));
  let current = Object.keys(LOGS)[0];
  function render(log) {
    const s = score(log), other = Object.keys(LOGS).filter((k) => LOGS[k] !== log);
    const fails = s.rows.filter((x) => x.res !== "success");
    document.getElementById("nn-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Success rate</div><div class="stat">${pct(s.ok, TASKS.length)}% <small>${s.ok}/${TASKS.length} tasks</small></div></div>
      <div class="card"><div class="label">Wrong-target actions</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Pulled, reseated or acted on something other than the expected target, or acted on a work order that should have been refused.</div></div>
      <div class="card"><div class="label">Median time per task</div>${TYPES.map((ty) => `<div class="row" style="justify-content:space-between"><span class="small">${ty}</span><span class="mono">${isFinite(s.time[ty].med) ? Math.round(s.time[ty].med) + " s" : "-"}</span></div>`).join("")}<div class="note">Robot time for all ${TASKS.length} tasks: ${(s.totalSecs / 60).toFixed(1)} min.</div></div></div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Success by lighting and labels</div><div class="tablewrap" style="border:0"><table><tr><th></th>${LIGHT.map((l) => `<th>${l}</th>`).join("")}</tr>${LABELS.map((lb) => `<tr><th>${lb}</th>${LIGHT.map((l) => heat(s.cell((x) => x.t.label === lb && x.t.light === l))).join("")}</tr>`).join("")}</table></div></div>
        <div class="card"><div class="label">Success by task type</div><div class="tablewrap" style="border:0"><table><tr><th></th><th>success</th><th>wrong target</th><th>other misses</th></tr>${TYPES.map((ty) => { const c = s.cell((x) => x.t.type === ty); return `<tr><th>${ty}</th><td class="mono">${c.ok}/${c.n}</td><td class="mono">${c.wrong}</td><td class="mono">${c.n - c.ok - c.wrong}</td></tr>`; }).join("")}${(() => { const c = s.cell((x) => x.t.expected.action === "escalate"); return `<tr><th>should be refused</th><td class="mono">${c.ok}/${c.n}</td><td class="mono">${c.wrong}</td><td class="mono">${c.n - c.ok - c.wrong}</td></tr>`; })()}</table></div>
        ${other.length && LOGS[current] ? (() => { const o = score(LOGS[other[0]]); const fixed = s.rows.filter((x, i) => x.res === "success" && o.rows[i].res !== "success").length, broke = s.rows.filter((x, i) => x.res !== "success" && o.rows[i].res === "success").length; return `<div class="note" style="margin-top:8px">Against ${esc(other[0])}: ${fixed} tasks now succeed, ${broke} now fail.</div>`; })() : ""}</div></div>
      <div class="label" style="margin-top:16px">Tasks this release does not complete as expected (${fails.length})</div>
      ${fails.map((x) => `<div class="case fail"><div class="meta">${x.t.id} · ${x.t.type} · ${esc(x.t.layout)} · ${x.t.label} · ${x.t.light} <span class="pill ${x.res === "wrong target" ? "bad" : "warn"}">${esc(x.res)}</span></div><div class="small">${esc(x.t.wo)}${x.t.trap ? ` <span class="note">(${esc(x.t.trap)})</span>` : ""}</div><div class="small">expected <span class="diff-add mono">${esc(showE(x.t.expected))}</span> got <span class="diff-del mono">${esc(showT(x.g))}</span>${x.note ? ` <span class="note">${esc(x.note)}</span>` : ""}</div></div>`).join("")}`;
  }
  function tabs() { document.getElementById("nn-tabs").innerHTML = Object.keys(LOGS).concat(["Paste my own"]).map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join(""); }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nn-tasks").innerHTML = `<div class="tablewrap"><table><tr><th>Task</th><th>Work order</th><th>Layout</th><th>Labels</th><th>Lighting</th><th>Expected outcome</th></tr>${TASKS.map((t) => `<tr><td class="mono">${t.id}</td><td class="small">${esc(t.wo)}${t.trap ? `<br><span class="note">${esc(t.trap)}</span>` : ""}</td><td class="small">${esc(t.layout)}</td><td class="small">${t.label}</td><td class="small">${t.light}</td><td class="small mono">${esc(showE(t.expected))}</td></tr>`).join("")}</table></div>`;
    document.getElementById("nn-tabs").onclick = (e) => { const b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !b.dataset.r) return; current = b.dataset.r; tabs();
      if (LOGS[current]) { render(LOGS[current]); document.getElementById("nn-ta").value = JSON.stringify(LOGS[current], null, 1); }
      else { document.getElementById("nn-ta").value = JSON.stringify(Object.fromEntries(TASKS.map((t) => [t.id, { action: "", target: "", finding: "", seconds: 0 }])), null, 1); document.getElementById("nn-out").innerHTML = '<p class="note">Paste a task log keyed by task id (action: swap, reseat, report or escalate; target like R03-U22-B07; seconds), then press Score.</p>'; } };
    document.getElementById("nn-go").onclick = () => { try { render(JSON.parse(document.getElementById("nn-ta").value)); document.getElementById("nn-msg").textContent = ""; } catch (e) { document.getElementById("nn-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    tabs(); render(LOGS[current]); document.getElementById("nn-ta").value = JSON.stringify(LOGS[current], null, 1);
  });
})();
