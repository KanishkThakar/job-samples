/* Publish advice back-test set (demo). Six invented brands, each with a 45 day history of daily AI answers to its
   tracked questions, simulated with a seeded random generator, and hard cases planted on purpose: an assistant model
   update in the same week as a publish, plain day-to-day noise, a tiny question set, a page crawled only after the
   check, competitor news and a plain improvement that should be easy. Each history is marked with what truly caused
   the change. Each release is a rule for claiming "this publish worked"; the tool scores it against a naive
   no-change control and reports false wins, missed wins and how many days of data each true win needs.
   All brands, questions and assistants are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let a = seed >>> 0; return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAYS = 45, PRE = 7, POST = 7, CTRL_N = 40;
  // p(d): chance the brand is named in one answer on day d. ctrl(d): same for a reference brand on the same assistant.
  const CASES = [
    { id: "R1", brand: "Larkwell CRM", tag: "plain improvement", n: 40, pub: 14, crawl: 15, seed: 11,
      p: (d) => (d >= 15 ? 0.55 : 0.3), ctrl: () => 0.4, truth: "publish", why: "The page was crawled the day after publishing and the brand is named far more often from then on." },
    { id: "R2", brand: "Quillo Desk", tag: "model update", n: 40, pub: 14, crawl: 15, seed: 22, event: { day: 15, text: "Assistant 2 changed model" },
      p: (d) => (d >= 15 ? 0.5 : 0.3), ctrl: (d) => (d >= 15 ? 0.6 : 0.4), truth: "model update", why: "Assistant 2 changed its model on day 15 and every brand, the reference brand included, is named about 20 points more often." },
    { id: "R3", brand: "Brimfold Ops", tag: "day-to-day noise", n: 40, pub: 14, crawl: 15, seed: 33,
      p: () => 0.35, ctrl: () => 0.4, truth: "none", why: "Nothing changed. The brand is named on some days and dropped on others at the same underlying rate." },
    { id: "R4", brand: "Tessaly Books", tag: "tiny question set", n: 3, pub: 14, crawl: 15, seed: 26,
      p: () => 0.33, ctrl: () => 0.4, truth: "none", why: "Only 3 tracked questions, so one answer moves the daily share by 33 points. Nothing changed." },
    { id: "R5", brand: "Corvane HR", tag: "late crawl", n: 40, pub: 14, crawl: 24, seed: 55,
      p: (d) => (d >= 24 ? 0.5 : 0.3), ctrl: () => 0.4, truth: "publish", why: "The page was only crawled on day 24, ten days after publishing, so a check in the first week sees nothing." },
    { id: "R6", brand: "Pennick Pay", tag: "competitor news", n: 40, pub: 14, crawl: 15, seed: 66, event: { day: 15, text: "competitor dropped from a review site" },
      p: (d) => (d >= 15 ? 0.45 : 0.3), ctrl: () => 0.4, truth: "competitor news", why: "A competitor lost a review site mention on day 15, so answers named this brand more often. The publish did nothing." }
  ];
  function series(n, f, r) { const out = []; for (let d = 0; d < DAYS; d++) { let k = 0; for (let q = 0; q < n; q++) if (r() < f(d)) k++; out.push(k / n); } return out; }
  CASES.forEach((c) => { const r = rng(c.seed); c.brandS = series(c.n, c.p, r); c.ctrlS = series(CTRL_N, c.ctrl, r); c.win = c.truth === "publish"; });

  const OPTIONS = {
    control: [["on", "subtract the reference brand's change"], ["off", "no reference brand"]],
    start: [["crawl", "count from the day after the crawl"], ["publish", "count from the day after publishing"]],
    test: [["se", "lift must beat 2 standard errors"], ["pts", "any lift over 5 points"]],
    news: [["flag", "no claim when competitor news is in the window"], ["ignore", "ignore competitor news"]]
  };
  const LABEL = { control: "Reference brand", start: "Window start", test: "Win test", news: "Competitor news" };
  const RELEASES = {
    "Release A": { control: "off", start: "publish", test: "se", news: "flag" },
    "Release B": { control: "on", start: "crawl", test: "pts", news: "ignore" }
  };
  const custom = { control: "on", start: "crawl", test: "se", news: "flag" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  function judge(c, o, post) {
    post = post || POST;
    const s = o.start === "crawl" ? c.crawl + 1 : c.pub + 1;
    const pre = c.brandS.slice(s - PRE, s), aft = c.brandS.slice(s, s + post);
    const cpre = c.ctrlS.slice(s - PRE, s), caft = c.ctrlS.slice(s, s + post);
    let lift = mean(aft) - mean(pre);
    const pb = mean(pre.concat(aft)), pc = mean(cpre.concat(caft));
    let v = pb * (1 - pb) * (1 / (PRE * c.n) + 1 / (post * c.n));
    if (o.control === "on") { lift -= mean(caft) - mean(cpre); v += pc * (1 - pc) * (1 / (PRE * CTRL_N) + 1 / (post * CTRL_N)); }
    const se = Math.sqrt(v), bar = o.test === "se" ? 2 * se : 0.05;
    const flagged = o.news === "flag" && c.event && /competitor/.test(c.event.text) && c.event.day >= s - PRE && c.event.day < s + post;
    const claim = !flagged && lift > bar;
    return { s, lift, se, bar, flagged, claim };
  }
  function daysNeeded(c, o) { for (let k = 1; k <= 20; k++) if (judge(c, o, k).claim) return k; return null; }
  function runAll(o) {
    return CASES.map((c) => { const j = judge(c, o); const cat = j.claim && !c.win ? "false" : !j.claim && c.win ? "missed" : "ok"; return { c, j, cat, need: c.win ? daysNeeded(c, o) : null }; });
  }
  const API = { CASES, RELEASES, custom, optsFor, judge, daysNeeded, runAll, rng };
  if (typeof module === "object" && module) module.exports = API;
  if (typeof document === "undefined") return;

  const pct = (x) => (x * 100).toFixed(1);
  function chart(c, j) {
    const W = 520, H = 150, L = 28, B = 18, x = (d) => L + (d * (W - L - 6)) / (DAYS - 1), y = (v) => 6 + (1 - v) * (H - B - 6);
    const line = (s, col) => `<polyline fill="none" stroke="${col}" stroke-width="1.6" points="${s.map((v, d) => x(d).toFixed(1) + "," + y(v).toFixed(1)).join(" ")}"/>`;
    const vl = (d, col, t) => `<line x1="${x(d)}" x2="${x(d)}" y1="6" y2="${H - B}" stroke="${col}" stroke-dasharray="3 3"/><text x="${x(d) + 3}" y="${H - B - 4}" font-size="9" fill="${col}">${t}</text>`;
    const band = `<rect x="${x(j.s - PRE)}" width="${x(j.s - 1) - x(j.s - PRE)}" y="6" height="${H - B - 6}" fill="#e7ecf5"/><rect x="${x(j.s)}" width="${x(j.s + POST - 1) - x(j.s)}" y="6" height="${H - B - 6}" fill="#e6f2e6"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#fff" role="img" aria-label="Daily share of answers naming ${esc(c.brand)}">${band}
      ${[0, 0.5, 1].map((v) => `<text x="2" y="${y(v) + 3}" font-size="9" fill="#555">${v * 100}%</text>`).join("")}
      ${line(c.ctrlS, "#999")}${line(c.brandS, "#1d4f91")}${vl(c.pub, "#b05a00", "publish")}${c.crawl !== c.pub + 1 ? vl(c.crawl, "#6b3fa0", "crawl") : ""}${c.event ? vl(c.event.day, "#a01d2b", c.event.day === c.crawl ? "" : "event") : ""}
      <text x="${L}" y="${H - 3}" font-size="9" fill="#555">day 0</text><text x="${W - 40}" y="${H - 3}" font-size="9" fill="#555">day ${DAYS - 1}</text></svg>
      <p class="small">Blue: ${esc(c.brand)} (${c.n} questions). Grey: reference brand on the same assistant (${CTRL_N} questions). Shaded: the 7 days before and after the window start this release uses.</p>`;
  }
  let ver = "Release A", sel = "R1";
  function render() {
    $("rfx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("rfx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), n = (k) => R.filter((r) => r.cat === k).length, ok = n("ok");
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const ctrlMissed = CASES.filter((c) => c.win).length;
    $("rfx-stats").innerHTML = st("Histories judged right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("False wins", n("false"), n("false") ? "bad" : "good", "credited a publish that did nothing") + st("Missed wins", n("missed"), n("missed") ? "bad" : "good", "a publish that worked, not credited") + st("No-change control", ctrlMissed + " missed", "info", "never claims a win: 0 false wins, " + (R.length - ctrlMissed) + " of " + R.length + " right");
    $("rfx-reg").textContent = ver === "Release A" ? "Release A is the baseline." : (() => { const A = runAll(RELEASES["Release A"]); const fixed = R.filter((r, i) => r.cat === "ok" && A[i].cat !== "ok").length, broke = R.filter((r, i) => r.cat !== "ok" && A[i].cat === "ok").length; return `Against Release A: ${fixed} histories fixed, ${broke} newly wrong.`; })();
    $("rfx-list").innerHTML = `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:460px"><thead><tr><th>Brand</th><th>Planted case</th><th>True cause</th><th>Lift</th><th>Verdict</th><th>Days needed</th></tr></thead><tbody>${R.map((r) => `<tr data-k="${r.c.id}" style="cursor:pointer${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><td>${r.c.id} ${esc(r.c.brand)}</td><td class="small">${esc(r.c.tag)}</td><td class="small">${esc(r.c.truth)}</td><td class="small mono">${pct(r.j.lift)}</td><td><span class="pill ${r.cat === "ok" ? "good" : "bad"}">${r.j.flagged ? "no claim (news)" : r.j.claim ? "win" : "no win"}${r.cat === "false" ? ", false win" : r.cat === "missed" ? ", missed win" : ""}</span></td><td class="small">${r.c.win ? (r.need ? r.need + " days" : "over 20 days") : "none"}</td></tr>`).join("")}</tbody></table></div><p class="small">Lift is in points of answer share, after the window start. Days needed: post-window days this rule needs before it credits a real win (7 days before the start are always used).</p>`;
    const r = R.find((x) => x.c.id === sel);
    $("rfx-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.brand)}: ${esc(r.c.tag)}</div>${chart(r.c, r.j)}
      <p class="small"><b>What truly happened:</b> ${esc(r.c.why)}</p>
      <p class="small mono">window starts day ${r.j.s}; lift ${pct(r.j.lift)} pts; bar ${pct(r.j.bar)} pts${optsFor(ver).test === "se" ? " (2 standard errors)" : ""}${r.j.flagged ? "; competitor news in window, no claim" : ""}</p>
      <span class="pill ${r.cat === "ok" ? "good" : "bad"}">${r.cat === "ok" ? "judged right" : r.cat === "false" ? "false win" : "missed win"}</span>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("rfx-custom").innerHTML = `<div class="label">Build your own advice check</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rfx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("rfx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rfx-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("rfx-c-" + k).onchange = () => { custom[k] = $("rfx-c-" + k).value; render(); }));
    render();
  });
})();
