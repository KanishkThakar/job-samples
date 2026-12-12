/* Physician schedule checker (demo). A synthetic group of eight physicians, four weeks of day shifts, nights and home
   call, coverage minimums, call and rest rules, and time-off requests. Three generated schedules (two synthetic generator
   releases and a reference greedy) are checked by an independent validator that reports rule breaks, coverage gaps
   (and whether the requests make them unavoidable) and loads against FTE targets. Names, rules and weights are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], N_DAYS = 28;
  const dayName = (d) => `W${Math.floor(d / 7) + 1} ${DOW[d % 7]}`, weekend = (d) => d % 7 >= 5;
  const DOCS = [
    { id: "Adeyemi", fte: 1.0 }, { id: "Brandt", fte: 1.0 }, { id: "Castell", fte: 1.0 }, { id: "Dorsey", fte: 0.8 },
    { id: "Eklund", fte: 0.8 }, { id: "Farrow", fte: 1.0 }, { id: "Gill", fte: 0.6 }, { id: "Hollis", fte: 1.0 },
  ];
  const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const OFF = { Brandt: span(7, 13), Eklund: span(14, 16), Gill: span(4, 6), Adeyemi: [24, 25], Castell: [24, 25], Farrow: [24], Hollis: [24], Dorsey: [26, 27] };
  const RULES = { needD: (d) => weekend(d) ? 2 : 3, needN: 1, needC: 1, maxNights: 3, maxRun: 6, tolerance: 0.15 };
  const POINTS = { D: 1, N: 1.25, C: 0.5 };           // the synthetic group's workload weights
  const isOff = (p, d) => (OFF[p] || []).includes(d);

  // Greedy generator. Releases differ only in which rules it remembers and how it measures load.
  function generate(o) {
    const S = Object.fromEntries(DOCS.map((p) => [p.id, Array(N_DAYS).fill("-")])), pts = Object.fromEntries(DOCS.map((p) => [p.id, 0]));
    const fte = (p) => DOCS.find((x) => x.id === p).fte * (N_DAYS - (OFF[p] || []).length) / N_DAYS, ratio = (p) => o.byFte ? pts[p] / fte(p) : pts[p];
    const run = (p, d) => { let k = 0; while (d - 1 - k >= 0 && S[p][d - 1 - k] !== "-") k++; return k; };
    const nights = (p, d) => { let k = 0; while (d - 1 - k >= 0 && S[p][d - 1 - k] === "N") k++; return k; };
    const pick = (list) => list.sort((a, b) => ratio(a) - ratio(b) || a.localeCompare(b))[0];
    for (let d = 0; d < N_DAYS; d++) {
      const free = () => DOCS.map((p) => p.id).filter((p) => !isOff(p, d) && S[p][d] === "-" && run(p, d) < RULES.maxRun);
      const prevN = d ? DOCS.map((p) => p.id).find((p) => S[p][d - 1] === "N") : null;
      let n = prevN && free().includes(prevN) && nights(prevN, d) < RULES.maxNights ? prevN : pick(free().filter((p) => nights(p, d) < RULES.maxNights && (!o.rest || !d || S[p][d - 1] !== "N")));
      if (n) { S[n][d] = "N"; pts[n] += POINTS.N; }
      const okDay = (p) => !o.rest || !d || S[p][d - 1] !== "N";
      const c = pick(free().filter((p) => okDay(p) && (!o.noBackToBackCall || !d || S[p][d - 1] !== "C")));
      if (c) { S[c][d] = "C"; pts[c] += POINTS.C; }
      for (let k = 0; k < RULES.needD(d); k++) { const p = pick(free().filter(okDay)); if (!p) break; S[p][d] = "D"; pts[p] += POINTS.D; }
    }
    return Object.fromEntries(Object.entries(S).map(([p, a]) => [p, a.join("")]));
  }
  const GENS = {
    "Generator v1 (synthetic)": generate({ rest: false, noBackToBackCall: true, byFte: false }),
    "Generator v2 (synthetic)": generate({ rest: true, noBackToBackCall: false, byFte: true }),
    "Reference greedy, all rules": generate({ rest: true, noBackToBackCall: true, byFte: true }),
  };

  // Independent validator: reads only the schedule strings, the requests and the rule table.
  function validate(S) {
    const issues = [], ids = DOCS.map((p) => p.id), at = (p, d) => (S[p] || "")[d] || "-";
    Object.keys(S).filter((p) => !ids.includes(p)).forEach((p) => issues.push({ rule: "format", msg: `unknown physician "${p}"` }));
    ids.forEach((p) => { if (typeof S[p] !== "string" || S[p].length !== N_DAYS || /[^DNC-]/.test(S[p])) issues.push({ rule: "format", who: p, msg: `${p}: needs ${N_DAYS} characters from D, N, C, -` }); });
    const cover = [];
    for (let d = 0; d < N_DAYS; d++) {
      const cnt = { D: 0, N: 0, C: 0 }; ids.forEach((p) => { const s = at(p, d); if (cnt[s] !== undefined) cnt[s]++; });
      const need = { D: RULES.needD(d), N: RULES.needN, C: RULES.needC }, avail = ids.filter((p) => !isOff(p, d)).length, needAll = need.D + need.N + need.C;
      cover.push({ d, cnt, need });
      ["D", "N", "C"].forEach((k) => { if (cnt[k] < need[k]) issues.push({ rule: "coverage", day: d, msg: `${dayName(d)}: ${cnt[k]} of ${need[k]} ${{ D: "day", N: "night", C: "call" }[k]} shift${need[k] > 1 ? "s" : ""}`, unavoidable: avail < needAll, avail, needAll }); });
      ids.forEach((p) => {
        const s = at(p, d);
        if (s !== "-" && isOff(p, d)) issues.push({ rule: "time off", who: p, day: d, msg: `${p} works ${s} on ${dayName(d)} during approved time off` });
        if (d && at(p, d - 1) === "N" && (s === "D" || s === "C")) issues.push({ rule: "rest after night", who: p, day: d, msg: `${p}: ${s} on ${dayName(d)} straight after a night` });
        if (d && s === "C" && at(p, d - 1) === "C") issues.push({ rule: "call spacing", who: p, day: d, msg: `${p}: call on ${dayName(d - 1)} and ${dayName(d)}` });
        if (d >= RULES.maxNights && s === "N" && span(d - RULES.maxNights, d - 1).every((x) => at(p, x) === "N")) issues.push({ rule: "night run", who: p, day: d, msg: `${p}: more than ${RULES.maxNights} nights in a row ending ${dayName(d)}` });
        if (d >= RULES.maxRun && s !== "-" && span(d - RULES.maxRun, d - 1).every((x) => at(p, x) !== "-")) issues.push({ rule: "run length", who: p, day: d, msg: `${p}: more than ${RULES.maxRun} working days in a row ending ${dayName(d)}` });
      });
    }
    const tot = (p) => [...(S[p] || "")].reduce((a, s) => a + (POINTS[s] || 0), 0), all = ids.reduce((a, p) => a + tot(p), 0);
    const share = (p) => p.fte * span(0, N_DAYS - 1).filter((d) => !isOff(p.id, d)).length, shareSum = DOCS.reduce((a, p) => a + share(p), 0);  // FTE pro-rated for approved time off
    const loads = DOCS.map((p) => { const target = all * share(p) / shareSum, got = tot(p.id), dev = target ? got / target - 1 : 0; return { p: p.id, fte: p.fte, got, target, dev, wk: [...(S[p.id] || "")].filter((s, d) => s !== "-" && weekend(d)).length }; });
    loads.filter((l) => Math.abs(l.dev) > RULES.tolerance).forEach((l) => issues.push({ rule: "unbalanced load", who: l.p, msg: `${l.p} (FTE ${l.fte.toFixed(1)}): ${l.got} points vs target ${l.target.toFixed(1)} (${l.dev > 0 ? "+" : ""}${Math.round(100 * l.dev)}%)` }));
    return { issues, cover, loads };
  }

  const COL = { D: "var(--accent-soft)", N: "#2b2f3a", C: "var(--warn-soft)" };
  function show(S, label) {
    const V = validate(S), badCell = {}; V.issues.forEach((i) => { if (i.who && i.day !== undefined) badCell[i.who + "|" + i.day] = 1; });
    const byRule = {}; V.issues.forEach((i) => { byRule[i.rule] = (byRule[i.rule] || 0) + 1; });
    const gaps = V.issues.filter((i) => i.rule === "coverage");
    let h = `<div class="grid3"><div class="card"><div class="label">Rule breaks</div><div class="stat" style="color:${V.issues.length - gaps.length ? "var(--bad)" : "var(--good)"}">${V.issues.filter((i) => i.rule !== "coverage" && i.rule !== "unbalanced load").length}</div><div class="note">${Object.entries(byRule).filter(([r]) => r !== "coverage" && r !== "unbalanced load").map(([r, n]) => `${r} ${n}`).join(" · ") || "none"}</div></div>
      <div class="card"><div class="label">Coverage gaps</div><div class="stat" style="color:${gaps.length ? "var(--bad)" : "var(--good)"}">${gaps.length}</div><div class="note">${gaps.filter((g) => g.unavoidable).length} unavoidable with these time-off requests</div></div>
      <div class="card"><div class="label">Loads outside ±${RULES.tolerance * 100}% of FTE target</div><div class="stat" style="color:${byRule["unbalanced load"] ? "var(--warn)" : "var(--good)"}">${byRule["unbalanced load"] || 0}</div><div class="note">points: day ${POINTS.D}, night ${POINTS.N}, call ${POINTS.C}</div></div></div>`;
    h += `<div class="tablewrap" style="margin-top:14px"><table class="du-grid"><tr><th></th>${span(0, N_DAYS - 1).map((d) => `<th class="${weekend(d) ? "du-we" : ""}">${d % 7 === 0 ? "W" + (d / 7 + 1) + "<br>" : "<br>"}${DOW[d % 7][0]}</th>`).join("")}</tr>${DOCS.map((p) => `<tr><td class="small"><b>${p.id}</b> <span class="note">${p.fte.toFixed(1)}</span></td>${span(0, N_DAYS - 1).map((d) => { const s = (S[p.id] || "")[d] || "-", bad = badCell[p.id + "|" + d], off = isOff(p.id, d);
      return `<td title="${p.id} ${dayName(d)}" style="background:${s !== "-" ? COL[s] || "#fff" : off ? "repeating-linear-gradient(45deg,#eee,#eee 3px,#fff 3px,#fff 6px)" : ""};color:${s === "N" ? "#fff" : "inherit"};${bad ? "outline:2px solid var(--bad);outline-offset:-2px" : ""}">${s === "-" ? "" : s}</td>`; }).join("")}</tr>`).join("")}
      ${["D", "N", "C"].map((k) => `<tr><td class="note small">${{ D: "day", N: "night", C: "call" }[k]} staffed</td>${V.cover.map((c) => `<td class="mono" style="${c.cnt[k] < c.need[k] ? "background:var(--bad-soft);color:var(--bad);font-weight:700" : "color:var(--muted)"}">${c.cnt[k]}</td>`).join("")}</tr>`).join("")}</table></div><p class="note small">Hatched cells are approved time off; red outlines are rule breaks. ${esc(label)}.</p>`;
    h += `<div class="grid2" style="margin-top:10px"><div class="card"><div class="label">Load against FTE target</div>${V.loads.map((l) => `<div style="margin:6px 0"><div class="row small" style="justify-content:space-between"><span>${l.p} · FTE ${l.fte.toFixed(1)} · ${l.wk} weekend shifts</span><span class="mono" style="color:${Math.abs(l.dev) > RULES.tolerance ? "var(--bad)" : "inherit"}">${l.got} / ${l.target.toFixed(1)}</span></div><div class="bar"><span style="width:${Math.min(100, 60 * l.got / l.target)}%;background:${Math.abs(l.dev) > RULES.tolerance ? "var(--bad)" : "var(--good)"}"></span></div></div>`).join("")}<div class="note">Full bar width is 167% of target; the target sits at 60%.</div></div>
      <div class="card"><div class="label">Validator report (${V.issues.length})</div><div style="max-height:360px;overflow:auto">${V.issues.length ? V.issues.map((i) => `<div class="small" style="margin:3px 0"><span class="pill ${i.rule === "unbalanced load" ? "warn" : i.unavoidable ? "warn" : "bad"}">${i.rule}${i.unavoidable ? ", unavoidable" : ""}</span> ${esc(i.msg)}${i.rule === "coverage" ? ` <span class="note">(${i.avail} available, ${i.needAll} needed)</span>` : ""}</div>`).join("") : '<span class="pill good">every rule holds</span>'}</div></div></div>`;
    document.getElementById("du-out").innerHTML = h;
  }
  let cur = Object.keys(GENS)[0];
  function tabs() {
    const el = document.getElementById("du-tabs");
    el.innerHTML = Object.keys(GENS).concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => b.onclick = () => { cur = b.dataset.n; if (GENS[cur]) document.getElementById("du-ta").value = JSON.stringify(GENS[cur], null, 1); tabs(); if (GENS[cur]) show(GENS[cur], cur); });
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("du-rules").innerHTML = `<div class="small">Coverage minimums: ${RULES.needD(0)} day shifts on weekdays, ${RULES.needD(5)} on weekends, ${RULES.needN} night and ${RULES.needC} home call every day. One assignment per physician per day. No day shift or call the day after a night. At most ${RULES.maxNights} nights in a row and ${RULES.maxRun} working days in a row. No call on two days running. Time off: ${Object.entries(OFF).map(([p, ds]) => `${p} ${ds.length > 2 ? dayName(ds[0]) + " to " + dayName(ds[ds.length - 1]) : ds.map(dayName).join(", ")}`).join("; ")}.</div>`;
    document.getElementById("du-ta").value = JSON.stringify(GENS[cur], null, 1);
    document.getElementById("du-check").onclick = () => { try { const S = JSON.parse(document.getElementById("du-ta").value); show(S, GENS[cur] ? cur : "Your schedule"); } catch (e) { document.getElementById("du-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; } };
    tabs(); show(GENS[cur], cur);
  });
})();
