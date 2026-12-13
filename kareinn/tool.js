/* Dependency change checks (demo). Reads care plans, 12 weeks of daily care delivery records and the last dependency
   assessment for every resident in two invented care homes, and flags care time or task mix that has drifted from the
   assessment, assessments that are overdue and planned tasks that were never recorded. Produces a monthly report per
   home. Homes, residents, records and the dependency bands are all synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAY = 86400000, START = Date.UTC(2026, 8, 7), WEEKS = 12, REPORT_WEEKS = 4, REPORT_DATE = Date.UTC(2026, 10, 30);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const DOMAINS = ["Mobility", "Personal care", "Eating and drinking", "Continence", "Night care"];
  // Task templates: domain index, minutes per occurrence, carers needed.
  const TASKS = {
    transfer: { d: 0, label: "Assisted transfer", mins: 8, carers: 1 },
    walk: { d: 0, label: "Supervised walk with frame", mins: 10, carers: 1 },
    wash: { d: 1, label: "Wash and dress", mins: 25, carers: 1 },
    oral: { d: 1, label: "Oral care", mins: 5, carers: 1 },
    meal: { d: 2, label: "Meal support", mins: 15, carers: 1 },
    fluid: { d: 2, label: "Fluid prompt", mins: 2, carers: 1 },
    cont: { d: 3, label: "Continence check and change", mins: 10, carers: 1 },
    night: { d: 4, label: "Night check", mins: 3, carers: 1 },
    repos: { d: 4, label: "Repositioning", mins: 8, carers: 2 },
  };
  // Synthetic dependency bands on weekly staff minutes (set for this page, not any funder's scheme).
  const BANDS = [["A", 0], ["B", 420], ["C", 840], ["D", 1260]];
  const bandOf = (m) => BANDS.filter((b) => m >= b[1]).pop()[0];
  // Care plan per level: task -> times per day.
  const PLAN = [
    { walk: 1, wash: 1, oral: 1, fluid: 3, night: 1 },
    { transfer: 2, wash: 1, oral: 2, fluid: 4, cont: 2, night: 2 },
    { transfer: 4, wash: 1, oral: 2, meal: 1, fluid: 6, cont: 4, night: 3 },
    { transfer: 6, wash: 2, oral: 2, meal: 3, fluid: 6, cont: 5, night: 3, repos: 3 },
  ];
  // Planted scenarios (the answer key the checks are measured against).
  // rise: mobility and personal care grow to about 1.6x and transfers move to two carers; fall: everything drops to ~0.6x;
  // eat: meal support appears though the plan has none; miss: a planned task stops being recorded; overdue: old assessment.
  const HOMES = [
    { name: "Brimvoss House", residents: [
      ["R-9101", 1, "2026-08-12", []], ["R-9102", 2, "2026-04-20", ["overdue"]], ["R-9103", 1, "2026-07-02", ["rise"]],
      ["R-9104", 0, "2026-08-30", []], ["R-9105", 1, "2026-06-24", ["eat"]], ["R-9106", 3, "2026-07-15", []],
      ["R-9107", 2, "2026-03-11", ["rise", "overdue"]], ["R-9108", 0, "2026-07-28", []], ["R-9109", 2, "2026-06-09", []],
      ["R-9110", 3, "2026-08-05", ["miss"]], ["R-9111", 1, "2026-08-21", []], ["R-9112", 2, "2026-07-08", ["fall"]]] },
    { name: "Quellaby Lodge", residents: [
      ["R-9201", 0, "2026-07-19", []], ["R-9202", 1, "2026-08-25", []], ["R-9203", 2, "2026-06-16", []],
      ["R-9204", 1, "2026-07-30", ["rise"]], ["R-9205", 3, "2026-08-14", []], ["R-9206", 2, "2026-07-06", ["eat", "miss"]],
      ["R-9207", 1, "2026-06-28", []], ["R-9208", 2, "2026-08-02", []], ["R-9209", 1, "2026-05-02", ["overdue"]],
      ["R-9210", 0, "2026-08-18", []]] },
  ];
  // ---------- generate plans and records ----------
  function generate() {
    let seed = 41;
    return HOMES.map((h) => ({ name: h.name, residents: h.residents.map(([id, lvl, assessed, sc]) => {
      const r = rng(seed++); const plan = Object.entries(PLAN[lvl]).map(([k, n]) => ({ key: k, ...TASKS[k], perDay: n }));
      const missKey = sc.includes("miss") ? (plan.find((p) => p.key === "repos") || plan.find((p) => p.key === "cont")).key : null;
      const records = []; // {day, key, mins, carers}
      for (let d = 0; d < WEEKS * 7; d++) {
        const w = d / 7, tRise = Math.max(0, (w - 2) / (WEEKS - 2));
        const tasks = plan.slice();
        if (sc.includes("eat") && w >= 4) { const m = tasks.find((p) => p.key === "meal"); if (m) tasks[tasks.indexOf(m)] = { ...m, extra: 2 }; else tasks.push({ key: "meal", ...TASKS.meal, perDay: 0, extra: 2 }); }
        for (const p of tasks) {
          let f = 1;
          if (sc.includes("rise") && (p.d === 0 || p.d === 1)) f = 1 + 0.6 * tRise;
          if (sc.includes("fall")) f = 1 - 0.4 * tRise;
          let n = p.perDay * f + (p.extra ? p.extra * Math.min(1, (w - 4) / 3) : 0);
          if (p.key === missKey && w >= 7) n = 0;
          let k = Math.floor(n); if (r() < n - k) k++;
          if (n > 0 && r() < 0.06) k = Math.max(0, k - 1); // ordinary gaps in recording
          for (let i = 0; i < k; i++) {
            const carers = p.key === "transfer" && sc.includes("rise") && w >= 6 && r() < 0.8 ? 2 : p.carers;
            records.push({ day: d, key: p.key, mins: Math.max(1, Math.round(p.mins * (0.8 + 0.4 * r()))), carers });
          }
        }
      }
      const assessedMins = plan.reduce((s, p) => s + p.perDay * p.mins * p.carers * 7, 0);
      return { id, lvl, assessed, scenarios: sc, plan, records, assessedMins, band: bandOf(assessedMins) };
    }) }));
  }
  const DATA = generate();
  // ---------- the checks ----------
  const MIX_LIMIT = 0.15, UNPLANNED_MIN = 8, OVER_PLAN = 1.5, REVIEW_DAYS = 182;
  function check(res, thr) {
    const from = (WEEKS - REPORT_WEEKS) * 7; const rec = res.records.filter((x) => x.day >= from);
    const recWeekly = rec.reduce((s, x) => s + x.mins * x.carers, 0) / REPORT_WEEKS;
    const drift = recWeekly / res.assessedMins - 1;
    const assessedDom = DOMAINS.map((_, i) => res.plan.filter((p) => p.d === i).reduce((s, p) => s + p.perDay * p.mins * p.carers * 7, 0));
    const recDom = DOMAINS.map((_, i) => rec.filter((x) => TASKS[x.key].d === i).reduce((s, x) => s + x.mins * x.carers, 0) / REPORT_WEEKS);
    const sa = assessedDom.reduce((a, b) => a + b, 0), sr = recDom.reduce((a, b) => a + b, 0) || 1;
    const tvd = 0.5 * DOMAINS.reduce((s, _, i) => s + Math.abs(assessedDom[i] / sa - recDom[i] / sr), 0);
    const unplanned = Object.keys(TASKS).filter((k) => !res.plan.some((p) => p.key === k) && rec.filter((x) => x.key === k).length >= UNPLANNED_MIN).map((k) => TASKS[k].label);
    const carerShift = res.plan.filter((p) => { const xs = rec.filter((x) => x.key === p.key); return xs.length && xs.filter((x) => x.carers > p.carers).length / xs.length > 0.25; }).map((p) => p.label);
    const tasks = res.plan.map((p) => { const n = rec.filter((x) => x.key === p.key).length, exp = p.perDay * 7 * REPORT_WEEKS; return { label: p.label, n, exp, ratio: n / exp }; });
    const neverRecorded = tasks.filter((t) => t.n === 0).map((t) => t.label);
    const underRecorded = tasks.filter((t) => t.n > 0 && t.ratio < 0.5).map((t) => t.label);
    const overPlan = tasks.filter((t) => t.ratio > OVER_PLAN);
    const due = Date.parse(res.assessed) + REVIEW_DAYS * DAY; const overdueDays = Math.round((REPORT_DATE - due) / DAY);
    const flags = [];
    if (drift > thr) flags.push(["bad", `care time ${Math.round(drift * 100)}% above assessment`]);
    if (drift < -thr) flags.push(["warn", `care time ${Math.round(-drift * 100)}% below assessment`]);
    unplanned.forEach((t) => flags.push(["bad", `recorded but not in the care plan: ${t}`]));
    overPlan.forEach((t) => flags.push(["bad", `${t.label} recorded ${t.ratio.toFixed(1)}x the plan`]));
    if (tvd > MIX_LIMIT) flags.push(["warn", `task mix shifted: ${Math.round(tvd * 100)}% of care time moved between areas`]);
    if (carerShift.length) flags.push(["warn", `${carerShift.join(", ")} now recorded with 2 carers`]);
    neverRecorded.forEach((t) => flags.push(["bad", `planned, never recorded: ${t}`]));
    underRecorded.forEach((t) => flags.push(["warn", `under-recorded: ${t}`]));
    if (overdueDays > 0) flags.push(["bad", `assessment overdue by ${overdueDays} days`]);
    else if (overdueDays > -31) flags.push(["info", `assessment due in ${-overdueDays} days`]);
    const found = { drift: Math.abs(drift) > thr, mix: tvd > MIX_LIMIT || unplanned.length > 0 || overPlan.length > 0, miss: neverRecorded.length > 0, overdue: overdueDays > 0 };
    const extraHours = Math.max(0, recWeekly - res.assessedMins) * REPORT_WEEKS / 60;
    const weekly = Array.from({ length: WEEKS }, (_, w) => res.records.filter((x) => x.day >= w * 7 && x.day < w * 7 + 7).reduce((s, x) => s + x.mins * x.carers, 0));
    return { recWeekly, drift, tvd, unplanned, overPlan, carerShift, tasks, neverRecorded, underRecorded, due, overdueDays, flags, found, extraHours, weekly, assessedDom, recDom, recBand: bandOf(recWeekly) };
  }
  // Which planted scenario should each check catch.
  const NAMES = { drift: "care time drift", mix: "extra tasks", miss: "unrecorded task", overdue: "overdue assessment" };
  const planted = (sc) => ({ drift: sc.includes("rise") || sc.includes("fall"), mix: sc.includes("eat"), miss: sc.includes("miss"), overdue: sc.includes("overdue") });

  function chart(res, c) {
    const W = 460, H = 200, L = 44, R = 10, T = 12, B = 28; const hi = Math.max(res.assessedMins, ...c.weekly) * 1.12;
    const x = (w) => L + (w / (WEEKS - 1)) * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Weekly recorded care minutes against the assessment">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    s += `<rect x="${x(WEEKS - REPORT_WEEKS) - 6}" y="${T}" width="${x(WEEKS - 1) - x(WEEKS - REPORT_WEEKS) + 12}" height="${H - T - B}" fill="#e8eefe" opacity=".6"/>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(res.assessedMins)}" y2="${y(res.assessedMins)}" stroke="#8a5a00" stroke-dasharray="5 4" stroke-width="1.5"/>`;
    s += `<path d="${c.weekly.map((v, w) => `${w ? "L" : "M"}${x(w).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="2.5"/>`;
    c.weekly.forEach((v, w) => { s += `<circle cx="${x(w)}" cy="${y(v)}" r="2.8" fill="#2f5bea"/>`; if (w % 2 === 0) s += `<text x="${x(w)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5d6170">${iso(START + w * 7 * DAY).slice(5)}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> recorded staff minutes per week</span><span><span style="display:inline-block;width:12px;height:0;border-top:2px dashed #8a5a00;vertical-align:middle"></span> last assessment</span><span><span style="display:inline-block;width:12px;height:10px;background:#e8eefe;vertical-align:middle"></span> report month</span></div>`;
  }
  let lastRows = [];
  function render() {
    const home = DATA[+document.getElementById("kr-home").value || 0];
    const thr = +document.getElementById("kr-thr").value / 100;
    document.getElementById("kr-thr-v").textContent = Math.round(thr * 100);
    const rows = home.residents.map((r) => ({ r, c: check(r, thr) })); lastRows = rows.map((x) => ({ home: home.name, ...x }));
    const flagged = rows.filter((x) => x.c.flags.some((f) => f[0] !== "info"));
    const up = rows.filter((x) => x.c.drift > thr), over = rows.filter((x) => x.c.overdueDays > 0);
    const never = rows.reduce((s, x) => s + x.c.neverRecorded.length, 0);
    const hours = rows.reduce((s, x) => s + x.c.extraHours, 0);
    const bandUp = rows.filter((x) => x.c.recBand > x.r.band);
    document.getElementById("kr-sum").innerHTML = `
      <div class="card"><div class="label">Residents to raise at review</div><div class="stat">${flagged.length}<small> of ${rows.length}</small></div><div class="note">${up.length} with care time above the assessment, ${bandUp.length} whose recorded time sits in a higher band.</div></div>
      <div class="card"><div class="label">Care hours above assessments</div><div class="stat">${hours.toFixed(0)}<small> h in the report month</small></div><div class="note">Recorded staff time beyond what the last assessments cover, summed over residents.</div></div>
      <div class="card"><div class="label">Overdue or unrecorded</div><div class="stat">${over.length}<small> overdue</small> · ${never}<small> task${never === 1 ? "" : "s"} never recorded</small></div><div class="note">Review interval ${REVIEW_DAYS} days; report date ${iso(REPORT_DATE)}.</div></div>`;
    const pill = (f) => `<span class="pill ${f[0]}" style="margin:2px 4px 2px 0">${esc(f[1])}</span>`;
    document.getElementById("kr-table").innerHTML = `<table><tr><th>Resident</th><th>Assessed</th><th>Band</th><th>Recorded (4 wk avg)</th><th>Band from records</th><th>Change</th><th>Flags</th></tr>${rows.map(({ r, c }) => `<tr><td class="mono">${r.id}</td><td class="mono">${r.assessedMins} min/wk<div class="note small">${r.assessed}</div></td><td>${r.band}</td><td class="mono">${Math.round(c.recWeekly)} min/wk</td><td>${c.recBand}${c.recBand !== r.band ? ` <span class="pill ${c.recBand > r.band ? "bad" : "warn"}">${c.recBand > r.band ? "higher" : "lower"}</span>` : ""}</td><td class="mono" style="color:${c.drift > thr ? "var(--bad)" : c.drift < -thr ? "var(--warn)" : "inherit"}">${c.drift >= 0 ? "+" : ""}${Math.round(c.drift * 100)}%</td><td>${c.flags.map(pill).join("") || '<span class="pill good">no change</span>'}</td></tr>`).join("")}</table>`;
    const sel = document.getElementById("kr-res"); const keep = sel.value;
    sel.innerHTML = rows.map(({ r, c }) => `<option value="${r.id}">${r.id}${c.flags.some((f) => f[0] !== "info") ? " (flagged)" : ""}</option>`).join("");
    const pick = rows.find((x) => x.r.id === keep) || rows.slice().sort((a, b) => b.c.drift - a.c.drift)[0]; sel.value = pick.r.id;
    detail(pick);
    // answer key comparison
    let plantedN = 0, foundN = 0; const misses = [], falseRes = [];
    rows.forEach(({ r, c }) => { const p = planted(r.scenarios); for (const k of Object.keys(p)) if (p[k]) { plantedN++; if (c.found[k]) foundN++; else misses.push(`${r.id} ${NAMES[k]}`); }
      if (!r.scenarios.length && c.flags.some((f) => f[0] !== "info")) falseRes.push(r.id); });
    document.getElementById("kr-truth").innerHTML = `<span class="pill ${foundN === plantedN && !falseRes.length ? "good" : "warn"}">answer key</span> The generator planted ${plantedN} issues in this home: care time drift, extra tasks outside the plan, a planned task that stopped being recorded and overdue assessments. The checks find ${foundN} of ${plantedN}${misses.length ? ` (missed: ${esc(misses.join(", "))})` : ""} and flag ${falseRes.length} resident${falseRes.length === 1 ? "" : "s"} with nothing planted${falseRes.length ? ` (${falseRes.join(", ")})` : ""}. Lower the threshold to see ordinary recording gaps start to look like drift.`;
  }
  function detail({ r, c }) {
    document.getElementById("kr-chart").innerHTML = chart(r, c);
    document.getElementById("kr-detail").innerHTML = `<div class="label">${r.id}: care plan against the report month</div>
      <table><tr><th>Area</th><th>Assessed min/wk</th><th>Recorded min/wk</th></tr>${DOMAINS.map((d, i) => `<tr><td>${d}</td><td class="mono">${Math.round(c.assessedDom[i])}</td><td class="mono" style="${c.recDom[i] > c.assessedDom[i] * 1.2 + 10 ? "color:var(--bad)" : ""}">${Math.round(c.recDom[i])}</td></tr>`).join("")}</table>
      <div class="label" style="margin-top:12px">Planned tasks, 4 weeks</div>
      <table><tr><th>Task</th><th>Planned</th><th>Recorded</th></tr>${c.tasks.map((t) => `<tr><td>${esc(t.label)}</td><td class="mono">${t.exp}</td><td class="mono" style="${t.n === 0 ? "color:var(--bad);font-weight:700" : t.ratio < 0.5 ? "color:var(--warn)" : ""}">${t.n}</td></tr>`).join("")}</table>
      <div class="note small" style="margin-top:8px">Next assessment due ${iso(c.due)}.</div>`;
  }
  function csv() {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [["home", "resident", "assessed_on", "assessed_min_wk", "band", "recorded_min_wk", "band_from_records", "change_pct", "extra_hours_month", "flags"].join(",")]
      .concat(lastRows.map(({ home, r, c }) => [home, r.id, r.assessed, r.assessedMins, r.band, Math.round(c.recWeekly), c.recBand, Math.round(c.drift * 100), c.extraHours.toFixed(1), c.flags.map((f) => f[1]).join("; ")].map(q).join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "dependency-report-2026-11.csv"; a.click();
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("kr-home").innerHTML = DATA.map((h, i) => `<option value="${i}">${esc(h.name)} (${h.residents.length} residents)</option>`).join("");
    document.getElementById("kr-home").value = "0";
    document.getElementById("kr-home").oninput = render; document.getElementById("kr-thr").oninput = render;
    document.getElementById("kr-res").oninput = () => { const t = +document.getElementById("kr-thr").value / 100; const r = DATA[+document.getElementById("kr-home").value || 0].residents.find((x) => x.id === document.getElementById("kr-res").value); detail({ r, c: check(r, t) }); };
    document.getElementById("kr-csv").onclick = csv;
    render();
  });
})();
