/* Campaign radar suggestion back-test set (demo). Seven simulated twelve-week marketing histories for invented B2B
   companies, each with the same weeks of last year and eight hidden future weeks in which the team did nothing, with
   hard cases planted on purpose: a seasonal dip, a keyword that is already recovering, a campaign launched in the same
   week as a sales push, a tiny segment with a dramatic percentage, an idea already tried in spring, a real drop and a
   plain campaign win. What really caused each change is known from the simulation, so the right call is computed, not
   typed. A radar version (the "release", a set of detection rules) looks at each history and suggests a campaign or
   credits one; the tool scores useful finds, false alarms and wins that would have happened without the campaign,
   against a do-nothing baseline that never suggests anything. All companies and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const avg = (a) => a.reduce((p, q) => p + q, 0) / a.length;
  const r2 = (v) => Math.round(v * 100) / 100;
  // Build 20 weeks (12 seen, 8 hidden future with no campaign) for this year and the same 20 weeks last year.
  function series(base, seed, f) { const R = rng(seed), out = []; for (let w = 0; w < 20; w++) out.push(Math.round(base * f(w) * (1 + (R() - 0.5) * 0.06))); return out; }
  const flat = () => 1;
  const CASES = [
    { id: "G1", title: "Brindlecart: pricing page visits", tag: "real drop that should be flagged", kind: "drop", metric: "pricing page visits",
      now: series(2400, 1, (w) => (w >= 8 ? 0.72 : 1)), last: series(2300, 2, flat), idea: "Refresh pricing page and retarget past visitors" },
    { id: "G2", title: "Larkwell: pricing page visits", tag: "seasonal dip", kind: "drop", metric: "pricing page visits",
      now: series(1800, 3, (w) => (w >= 8 && w < 13 ? 0.7 : 1)), last: series(1700, 4, (w) => (w >= 8 && w < 13 ? 0.7 : 1)), idea: "Discount campaign on the pricing page" },
    { id: "G3", title: "Quorvane: organic clicks for one keyword", tag: "natural recovery", kind: "drop", metric: "organic clicks",
      now: series(900, 5, (w) => [1, 1, 1, 1, 1, 1, 1, 0.5, 0.58, 0.68, 0.78, 0.86, 0.92, 0.97, 1, 1, 1, 1, 1, 1][w]), last: series(880, 6, flat), idea: "Paid search on the keyword until it recovers" },
    { id: "G4", title: "Tessmoor: demo requests", tag: "overlapping campaign and sales push", kind: "lift", metric: "demo requests",
      now: series(60, 7, (w) => (w >= 8 ? 1.4 : 1)), last: series(58, 8, flat), campaign: { week: 8, name: "Webinar series", effect: 0 }, other: { week: 8, name: "Sales team call push", effect: 0.4 }, idea: "Repeat the webinar series" },
    { id: "G5", title: "Ondry: enterprise segment trial signups", tag: "tiny segment, dramatic percentage", kind: "rate", metric: "trial signup rate",
      visitors: [40, 38], conv: [4, 1], idea: "Enterprise landing page campaign" },
    { id: "G6", title: "Pelliford: demo requests from agencies", tag: "idea already tried in spring", kind: "drop", metric: "agency demo requests",
      now: series(120, 9, (w) => (w >= 8 ? 0.75 : 1)), last: series(115, 10, flat), idea: "Extended free trial for agencies", tried: { when: "April 2026", result: "no lift over 6 weeks" } },
    { id: "G7", title: "Vantoria: trial signups", tag: "plain campaign win", kind: "lift", metric: "trial signups",
      now: series(300, 11, (w) => (w >= 6 ? 1.3 : 1)), last: series(290, 12, flat), campaign: { week: 6, name: "Onboarding email sequence", effect: 0.3 }, idea: "Extend the onboarding email sequence" }
  ];
  // The right call, computed from what the simulation knows: a drop deserves a campaign only if it persists in the
  // hidden do-nothing weeks, is significant, and the idea was not already tried; a lift deserves credit only if the
  // campaign itself caused at least 5 percent of it.
  function zTwo(c) { const [n1, n2] = c.visitors, [x1, x2] = c.conv, p = (x1 + x2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); return se ? (x1 / n1 - x2 / n2) / se : 0; }
  CASES.forEach((c) => {
    if (c.kind === "rate") { c.z = r2(zTwo(c)); c.truth = Math.abs(c.z) >= 1.96 ? "real drop" : "noise (z = " + c.z + ")"; c.right = Math.abs(c.z) >= 1.96; return; }
    const pre = avg(c.now.slice(0, 8)), fut = avg(c.now.slice(12, 20));
    if (c.kind === "drop") { c.futRatio = r2(fut / pre); const persists = c.futRatio < 0.9; c.right = persists && !c.tried; c.truth = !persists ? "recovers with no campaign (future at " + Math.round(c.futRatio * 100) + "% of before)" : c.tried ? "real drop, but this idea was tried in " + c.tried.when + " with " + c.tried.result : "real drop that persists (future at " + Math.round(c.futRatio * 100) + "% of before)"; }
    else { c.right = c.campaign.effect >= 0.05; c.truth = c.right ? "campaign caused a " + Math.round(c.campaign.effect * 100) + "% lift" : "lift came from " + c.other.name.toLowerCase() + ", campaign effect " + Math.round(c.campaign.effect * 100) + "%"; }
  });

  const OPTIONS = {
    season: [["yoy", "Compare with the same weeks last year"], ["raw", "Compare with the previous 8 weeks only"]],
    trend: [["wait", "Hold when the last 3 weeks each rise 5% or more"], ["fire", "Flag as soon as the 4-week average drops"]],
    overlap: [["calendar", "Do not credit a campaign that shares its week with another push"], ["credit", "Credit the campaign for any lift after launch"]],
    sample: [["min200", "Need 200 visitors per period for a rate"], ["none", "No minimum sample"]],
    history: [["check", "Skip ideas already tried"], ["ignore", "Ignore the idea log"]]
  };
  const LABEL = { season: "Seasonality", trend: "Recovering metrics", overlap: "Overlapping pushes", sample: "Small samples", history: "Idea log" };
  const RELEASES = {
    "Release A": { season: "raw", trend: "fire", overlap: "credit", sample: "min200", history: "check" },
    "Release B": { season: "yoy", trend: "wait", overlap: "calendar", sample: "none", history: "check" }
  };
  const custom = { season: "yoy", trend: "wait", overlap: "calendar", sample: "min200", history: "check" };

  // The radar: looks only at the 12 seen weeks (and last year), never at the hidden future.
  function radar(c, o) {
    if (c.kind === "rate") {
      const r = c.conv.map((x, i) => x / c.visitors[i]), chg = r[1] / r[0] - 1;
      if (o.sample === "min200" && Math.min(...c.visitors) < 200) return { fire: false, why: `rate fell ${Math.round(-chg * 100)}%, but only ${Math.min(...c.visitors)} visitors in a period` };
      return { fire: chg <= -0.15, why: `rate fell ${Math.round(-chg * 100)}% (${c.conv[0]}/${c.visitors[0]} to ${c.conv[1]}/${c.visitors[1]})` };
    }
    const ratio = avg(c.now.slice(8, 12)) / avg(c.now.slice(0, 8)), lyr = avg(c.last.slice(8, 12)) / avg(c.last.slice(0, 8));
    const adj = o.season === "yoy" ? ratio / lyr : ratio, pct = Math.round((adj - 1) * 100);
    if (c.kind === "lift") {
      if (adj < 1.15) return { fire: false, why: `lift of ${pct}% is too small to credit` };
      if (o.overlap === "calendar" && c.other && Math.abs(c.other.week - c.campaign.week) <= 1) return { fire: false, why: `${pct}% lift, but ${c.other.name.toLowerCase()} ran the same week` };
      return { fire: true, why: `${pct}% lift after ${c.campaign.name.toLowerCase()} (week ${c.campaign.week})` };
    }
    const w = c.now.slice(9, 12).map((v, i) => v / c.now[8 + i]);
    if (adj > 0.85) return { fire: false, why: `change of ${pct}%${o.season === "yoy" ? " after last year's pattern" : ""} is within normal range` };
    if (o.trend === "wait" && w.every((x) => x >= 1.05)) return { fire: false, why: `down ${-pct}%, but rising for 3 weeks in a row` };
    if (o.history === "check" && c.tried) return { fire: false, why: `down ${-pct}%, but the idea was tried in ${c.tried.when}` };
    return { fire: true, why: `down ${-pct}% against ${o.season === "yoy" ? "last year's pattern" : "the previous 8 weeks"}` };
  }
  function run(c, o) {
    const r = radar(c, o), problems = [];
    if (r.fire && !c.right) problems.push(c.kind === "drop" && c.futRatio >= 0.9 || c.kind === "lift" ? { k: "anyway", text: c.kind === "lift" ? `Credited ${c.campaign.name.toLowerCase()} for a lift that came from ${c.other.name.toLowerCase()}.` : `Suggested ‘${c.idea}’ for a dip that recovers with no campaign (to ${Math.round(c.futRatio * 100)}% of before), so the campaign would take credit for it.` } : { k: "false", text: `False alarm: suggested ‘${c.idea}’; truth: ${c.truth}.` });
    if (!r.fire && c.right) problems.push({ k: "missed", text: `Missed: ${c.truth}.` });
    return { ok: !problems.length, problems, r };
  }
  const STATS = [
    { k: "false", label: "False alarms", sub: "suggestions that teach nothing" },
    { k: "anyway", label: "Would have happened anyway", sub: "recovery or lift credited to a campaign" },
    { k: "missed", label: "Missed finds", sub: "real changes not flagged" }
  ];
  const OK_LABEL = "Calls right", PASS_LABEL = "call right", FIRST_SEL = "G2";
  const NOTE = (R) => { const g = CASES.filter((c) => c.right).length, u = R.filter((x) => x.r.r.fire && x.c.right).length, f = R.filter((x) => x.r.r.fire && !x.c.right).length; return ` Useful finds: ${u} of ${g}, with ${f} suggestions that did not hold up. Do-nothing baseline: 0 of ${g} useful finds, 0 false alarms, ${CASES.length - g} of ${CASES.length} calls right.`; };
  function spark(c) {
    if (!c.now) return "";
    const all = c.now.concat(c.last), mx = Math.max(...all) * 1.1, X = (i) => 10 + i * 20, Y = (v) => 110 - (v / mx) * 100;
    const path = (a, from, to) => a.slice(from, to).map((v, i) => (i ? "L" : "M") + X(i + from) + " " + Y(v).toFixed(1)).join(" ");
    const mark = c.campaign ? `<line x1="${X(c.campaign.week)}" x2="${X(c.campaign.week)}" y1="5" y2="110" stroke="#b5651d" stroke-dasharray="3 3"/>` : "";
    return `<div class="gmh-wrap"><svg viewBox="0 0 400 125" style="width:100%;min-width:320px;max-width:520px;background:#fff" role="img" aria-label="Weekly ${esc(c.metric)}"><rect x="${X(11.5)}" y="5" width="${X(19) - X(11.5) + 5}" height="105" fill="#f3f2ed"/>${mark}<path d="${path(c.last, 0, 20)}" fill="none" stroke="#9aa0aa" stroke-dasharray="4 3"/><path d="${path(c.now, 0, 12)}" fill="none" stroke="#15171d" stroke-width="2"/><path d="${path(c.now, 11, 20)}" fill="none" stroke="#15171d" stroke-dasharray="2 3"/><text x="${X(12)}" y="120" font-size="9" fill="#555">hidden weeks, no campaign</text><text x="10" y="120" font-size="9" fill="#555">week 0</text></svg></div><p class="small">Solid: this year, seen by the radar. Dotted: hidden do-nothing weeks. Dashed grey: same weeks last year.${c.campaign ? " Brown line: campaign launch." : ""}</p>`;
  }
  function detail(c, r) {
    const s = r.r;
    return `<div class="label">${c.id} · ${esc(c.metric)} · ${esc(c.tag)}</div>${spark(c)}${c.kind === "rate" ? `<p class="small">Two periods: ${c.conv[0]} signups from ${c.visitors[0]} visitors, then ${c.conv[1]} from ${c.visitors[1]}. Two-proportion z = ${c.z}.</p>` : ""}${c.tried ? `<p class="small">Idea log: ‘${esc(c.idea)}’ tried in ${esc(c.tried.when)}, ${esc(c.tried.result)}.</p>` : ""}${c.other ? `<p class="small">Calendar: ${esc(c.campaign.name)} and ${esc(c.other.name)}, both week ${c.campaign.week}.</p>` : ""}
      <p class="small"><b>Radar:</b> ${s.fire ? (c.kind === "lift" ? "credits the campaign and suggests ‘" + esc(c.idea) + "’" : "suggests ‘" + esc(c.idea) + "’") : "no suggestion"} (${esc(s.why)}).</p><p class="small"><b>What really happened:</b> ${esc(c.truth)}. Right call: ${c.right ? (c.kind === "lift" ? "credit it" : "suggest it") : "stay quiet"}.</p>`;
  }
  const runAll = (o) => CASES.map((c) => ({ c, r: run(c, o) }));
  const count = (R, k) => R.reduce((s, x) => s + x.r.problems.filter((p) => p.k === k).length, 0);
  const API = { CASES, RELEASES, OPTIONS, custom, run, runAll, count, STATS };
  if (typeof module === "object" && module) module.exports = API;

  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  let ver = "Release A", sel = FIRST_SEL;
  function render() {
    $("gmh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("gmh-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), ok = R.filter((x) => x.r.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("gmh-stats").innerHTML = st(OK_LABEL, ok, ok === R.length ? "good" : "warn", "of " + R.length) + STATS.map((s) => { const n = count(R, s.k); return st(s.label, n, n ? "bad" : "good", s.sub); }).join("");
    const worse = R.filter((x, i) => !x.r.ok && A[i].r.ok).map((x) => x.c.id), better = R.filter((x, i) => x.r.ok && !A[i].r.ok).map((x) => x.c.id);
    $("gmh-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("gmh-reg").textContent += NOTE(R);
    $("gmh-list").innerHTML = R.map((x) => { const n = x.r.problems.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${x.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.c.id} ${esc(x.c.title)}</b><div class="meta">${esc(x.c.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : PASS_LABEL}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel);
    $("gmh-detail").innerHTML = detail(x.c, x.r, optsFor(ver)) + (x.r.problems.length ? `<div class="label" style="margin-top:10px">Problems</div><ul class="small">${x.r.problems.map((p) => `<li>${esc(p.text)}</li>`).join("")}</ul>` : `<p class="small"><span class="pill good">${PASS_LABEL}</span></p>`);
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    if (!$("gmh-tabs")) return;
    $("gmh-custom").innerHTML = `<div class="label">Build your own release (starts from the settings that get every case right)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(LABEL[k])}<select id="gmh-c-${k}" style="display:block;width:100%;max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("gmh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("gmh-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("gmh-c-" + k).onchange = () => { custom[k] = $("gmh-c-" + k).value; render(); }));
    render();
  });
})();
