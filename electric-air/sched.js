/* Install crew scheduler (demo). A week of heat pump installs, three crews, skills, days off, permit and equipment
   dates, multi-day jobs and travel between zones. A branch-and-bound search builds the schedule; a separate
   validator re-checks any schedule against every rule. Jobs, crews and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const CREWS = [
    { id: "Crew A", skills: ["heat pump", "electrical", "ductwork"], zone: "North", off: [] },
    { id: "Crew B", skills: ["heat pump", "mini-split"], zone: "South", off: [2] },
    { id: "Crew C", skills: ["heat pump", "ductwork", "mini-split"], zone: "East", off: [4] },
  ];
  const J = (id, what, zone, days, skills, permit, equip, prio) => ({ id, what, zone, days, skills, permit, equip, prio });
  const JOBS = [
    J("J1", "Ducted heat pump + panel upgrade", "North", 2, ["heat pump", "electrical"], 0, 0, 3),
    J("J2", "Ductless mini-split, 2 heads", "South", 1, ["mini-split"], 0, 1, 2),
    J("J3", "Heat pump swap (like for like)", "East", 1, ["heat pump"], 0, 0, 2),
    J("J4", "Ducted heat pump + new ductwork", "East", 3, ["heat pump", "ductwork"], 1, 2, 3),
    J("J5", "Mini-split, 3 heads", "South", 2, ["mini-split"], 2, 2, 2),
    J("J6", "Heat pump + 200A panel", "North", 2, ["heat pump", "electrical"], 3, 3, 3),
    J("J7", "Heat pump swap", "South", 1, ["heat pump"], 0, 0, 1),
    J("J8", "Mini-split, 1 head", "East", 1, ["mini-split"], 4, 4, 1),
    J("J9", "Ductwork repair before install", "North", 1, ["ductwork"], 0, 0, 1),
    J("J10", "Heat pump swap", "North", 1, ["heat pump"], 1, 3, 1),
  ];
  const earliest = (j) => Math.max(j.permit, j.equip);
  const fits = (c, j, s) => j.skills.every((k) => c.skills.includes(k)) && s >= earliest(j) && s + j.days <= 5 && [...Array(j.days)].every((_, d) => !c.off.includes(s + d));
  // Branch and bound: maximise scheduled priority, then minimise out-of-zone crew days.
  function solve(limitMs = 600) {
    const order = JOBS.slice().sort((a, b) => b.prio - a.prio || b.days - a.days);
    const busy = CREWS.map(() => Array(5).fill(null));
    let best = { score: -1, travel: 1e9, plan: [] }, cur = [], t0 = performance.now(), nodes = 0, complete = true;
    const rest = order.map((_, i) => order.slice(i).reduce((s, j) => s + j.prio, 0)).concat(0);
    function dfs(i, score, travel) {
      nodes++; if (performance.now() - t0 > limitMs) { complete = false; return; }
      if (score + rest[i] < best.score) return;                                  // can't reach the best score
      if (score + rest[i] === best.score && travel >= best.travel) return;      // can't beat it on travel either
      if (i === order.length) { if (score > best.score || (score === best.score && travel < best.travel)) best = { score, travel, plan: cur.slice() }; return; }
      const j = order[i];
      CREWS.forEach((c, ci) => { for (let s = 0; s < 5; s++) { if (!fits(c, j, s)) continue; let free = true; for (let d = 0; d < j.days; d++) if (busy[ci][s + d]) free = false; if (!free) continue;
        for (let d = 0; d < j.days; d++) busy[ci][s + d] = j.id; cur.push({ job: j.id, crew: c.id, start: DAYS[s] });
        dfs(i + 1, score + j.prio, travel + (c.zone === j.zone ? 0 : j.days));
        cur.pop(); for (let d = 0; d < j.days; d++) busy[ci][s + d] = null; } });
      dfs(i + 1, score, travel); // leave this job unscheduled
    }
    dfs(0, 0, 0);
    return { ...best, nodes, complete, ms: Math.round(performance.now() - t0) };
  }
  // Independent validator: shares no code with the search above.
  function validate(plan) {
    const errs = [], seen = {}, occ = {};
    for (const p of plan) {
      const j = JOBS.find((x) => x.id === p.job), c = CREWS.find((x) => x.id === p.crew), s = DAYS.indexOf(p.start);
      if (!j) { errs.push(`${p.job}: no such job`); continue; } if (!c) { errs.push(`${p.job}: no such crew "${p.crew}"`); continue; } if (s < 0) { errs.push(`${p.job}: start "${p.start}" is not a weekday`); continue; }
      if (seen[j.id]) errs.push(`${j.id}: scheduled twice`); seen[j.id] = 1;
      const miss = j.skills.filter((k) => !c.skills.includes(k)); if (miss.length) errs.push(`${j.id}: ${c.id} lacks ${miss.join(", ")}`);
      if (s < j.permit) errs.push(`${j.id}: starts ${DAYS[s]} but the permit is only ready ${DAYS[j.permit]}`);
      if (s < j.equip) errs.push(`${j.id}: starts ${DAYS[s]} but equipment arrives ${DAYS[j.equip]}`);
      if (s + j.days > 5) errs.push(`${j.id}: ${j.days}-day job starting ${DAYS[s]} runs past Friday`);
      for (let d = s; d < Math.min(5, s + j.days); d++) { if (c.off.includes(d)) errs.push(`${j.id}: ${c.id} is off on ${DAYS[d]}`); const k = c.id + d; if (occ[k]) errs.push(`${c.id} double-booked on ${DAYS[d]} (${occ[k]} and ${j.id})`); occ[k] = j.id; }
    }
    return errs;
  }
  function grid(plan) {
    const cell = {}; for (const p of plan) { const j = JOBS.find((x) => x.id === p.job), s = DAYS.indexOf(p.start); if (!j || s < 0) continue; for (let d = s; d < Math.min(5, s + j.days); d++) (cell[p.crew + d] = cell[p.crew + d] || []).push(j); }
    return `<div class="tablewrap"><table><tr><th>Crew (home zone)</th>${DAYS.map((d) => `<th>${d}</th>`).join("")}</tr>${CREWS.map((c) => `<tr><td><b>${c.id}</b> <span class="note">${c.zone}</span></td>${DAYS.map((_, d) => c.off.includes(d) ? '<td class="note">off</td>' : `<td class="small">${(cell[c.id + d] || []).map((j) => `<span class="pill ${(cell[c.id + d] || []).length > 1 ? "bad" : j.zone === c.zone ? "info" : "warn"}">${j.id}</span>`).join(" ")}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  function show(plan, meta) {
    const errs = validate(plan), done = new Set(plan.map((p) => p.job)), left = JOBS.filter((j) => !done.has(j.id));
    const travel = plan.reduce((s, p) => { const j = JOBS.find((x) => x.id === p.job), c = CREWS.find((x) => x.id === p.crew); return s + (j && c && j.zone !== c.zone ? j.days : 0); }, 0);
    document.getElementById("ea-out").innerHTML = `${meta ? `<p class="small">Search: ${meta.nodes.toLocaleString()} nodes in ${meta.ms} ms, ${meta.complete ? "proved best" : "stopped at the time limit (best found so far)"}.</p>` : ""}${grid(plan)}
      <div class="grid2" style="margin-top:12px"><div class="card"><div class="label">Validator</div>${errs.length ? errs.map((e) => `<div class="small"><span class="pill bad">rejects</span> ${esc(e)}</div>`).join("") : '<span class="pill good">every rule holds</span>'}</div>
      <div class="card"><div class="label">Coverage</div><div class="small">${plan.length} of ${JOBS.length} jobs scheduled · ${travel} out-of-zone crew-days (amber)${left.length ? "<br>Not this week: " + left.map((j) => `${j.id} (${esc(j.what)}${earliest(j) + j.days > 5 ? ", can't fit after its permit/equipment date" : ""})`).join(", ") : ""}</div></div></div>`;
    document.getElementById("ea-ta").value = JSON.stringify(plan, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ea-jobs").innerHTML = `<div class="tablewrap"><table><tr><th>Job</th><th>Zone</th><th>Days</th><th>Needs</th><th>Permit ready</th><th>Equipment arrives</th><th>Priority</th></tr>${JOBS.map((j) => `<tr><td><b>${j.id}</b> ${esc(j.what)}</td><td>${j.zone}</td><td>${j.days}</td><td class="small">${j.skills.join(", ")}</td><td>${DAYS[j.permit]}</td><td>${DAYS[j.equip]}</td><td>${j.prio}</td></tr>`).join("")}</table></div>`;
    const go = () => { const r = solve(); show(r.plan, r); };
    document.getElementById("ea-solve").onclick = go;
    document.getElementById("ea-check").onclick = () => { try { show(JSON.parse(document.getElementById("ea-ta").value)); } catch (e) { document.getElementById("ea-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; } };
    go();
  });
})();
