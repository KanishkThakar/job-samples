/* Competitor signal pattern test set (demo). Signal streams (pricing pages, careers pages, changelogs, review sites,
   status pages) for five invented competitors, with hard cases planted on purpose: hiring that is mostly backfill,
   a beta flag in a changelog, reviews that dip only after an outage, a pricing page that only reorders its plans,
   a different company with a near-identical name on a review site, and a job post that sits one day outside the
   30-day window. The patterns a correct summary should name are marked by hand with the evidence behind each.
   Each release is a set of reading behaviours; the script runs it on every stream and reports invented patterns,
   missed shifts and patterns whose evidence does not hold. All companies and signals are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Date maths in whole UTC days. "Today" for the demo is fixed so the window never drifts.
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayNo = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const isoOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const pretty = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
  const TODAY = "2026-12-22", SPAN = 30;

  const COMPETITORS = [
    { name: "Quillborn", domain: "quillborn.example" }, { name: "Tavrello", domain: "tavrello.example" },
    { name: "Marrowdesk", domain: "marrowdesk.example" }, { name: "Oskenly", domain: "oskenly.example" },
    { name: "Brindlewick", domain: "brindlewick.example" }];

  // Every signal carries the domain of the page it was read from. type: job, changelog, pricing, review, outage.
  const S = [];
  const add = (id, domain, date, type, extra) => S.push(Object.assign({ id, domain, date, type }, extra));
  // Careers pages
  [["Q-J1", "2026-11-22"], ["Q-J2", "2026-11-23"], ["Q-J3", "2026-12-02"], ["Q-J4", "2026-12-09"], ["Q-J5", "2026-12-15"]].forEach(([id, d]) =>
    add(id, "quillborn.example", d, "job", { team: "Enterprise sales", title: "Enterprise account executive" }));
  add("Q-J6", "quillborn.example", "2026-12-04", "job", { team: "Engineering", title: "Backend engineer" });
  [["M-J1", "2026-11-28", "Support lead, EMEA", "Support lead (left October)"], ["M-J2", "2026-12-01", "Support agent", "Support agent (left November)"],
    ["M-J3", "2026-12-03", "Support agent", "Support agent (left November)"], ["M-J4", "2026-12-08", "Support agent", "Support agent (left December)"],
    ["M-J5", "2026-12-11", "Support operations analyst", null]].forEach(([id, d, t, r]) =>
    add(id, "marrowdesk.example", d, "job", { team: "Support", title: t, replaces: r }));
  add("O-J1", "oskenly.example", "2026-12-06", "job", { team: "Engineering", title: "Frontend engineer" });
  add("O-J2", "oskenly.example", "2026-12-16", "job", { team: "Engineering", title: "Data engineer" });
  // Changelogs
  add("O-C1", "oskenly.example", "2026-11-12", "changelog", { feature: "Audit export", status: "GA" });
  add("O-C2", "oskenly.example", "2026-12-05", "changelog", { feature: "Shared inbox", status: "GA" });
  add("T-C1", "tavrello.example", "2026-12-03", "changelog", { feature: "Routing rules", status: "beta" });
  add("B-C1", "brindlewick.example", "2026-12-12", "changelog", { feature: "Bulk edit fix", status: "fix" });
  // Pricing page snapshots: plans in the order the page shows them, monthly list price in invented units.
  add("O-P1", "oskenly.example", "2026-11-15", "pricing", { plans: [["Starter", 19], ["Pro", 49], ["Business", 99]] });
  add("O-P2", "oskenly.example", "2026-12-10", "pricing", { plans: [["Starter", 19], ["Pro", 55], ["Business", 99]] });
  add("Q-P1", "quillborn.example", "2026-11-01", "pricing", { plans: [["Basic", 15], ["Team", 39], ["Enterprise", 89]] });
  add("Q-P2", "quillborn.example", "2026-12-06", "pricing", { plans: [["Team", 39], ["Basic", 15], ["Enterprise", 89]] });
  add("T-P1", "tavrello.example", "2026-11-02", "pricing", { plans: [["Solo", 12], ["Crew", 30]] });
  add("T-P2", "tavrello.example", "2026-12-04", "pricing", { plans: [["Solo", 12], ["Crew", 30]] });
  // Status pages
  add("B-O1", "brindlewick.example", "2026-12-08", "outage", { note: "Sync outage, 5 hours" });
  // Review sites: listed name, domain on the listing, stars.
  const rev = (pre, domain, listed, rows) => rows.forEach(([d, r], i) => add(`${pre}${i + 1}`, domain, d, "review", { listed, stars: r }));
  rev("M-R", "marrowdesk.example", "Marrowdesk", [["2026-10-28", 4], ["2026-11-04", 5], ["2026-11-10", 4], ["2026-11-18", 4], ["2026-11-30", 3], ["2026-12-05", 3], ["2026-12-13", 4], ["2026-12-19", 2]]);
  rev("B-R", "brindlewick.example", "Brindlewick", [["2026-10-30", 4], ["2026-11-06", 4], ["2026-11-14", 5], ["2026-11-20", 4], ["2026-12-08", 1], ["2026-12-08", 2], ["2026-12-09", 1], ["2026-12-10", 2], ["2026-12-14", 4], ["2026-12-18", 5], ["2026-12-20", 4]]);
  rev("T-R", "tavrello.example", "Tavrello", [["2026-11-01", 4], ["2026-11-09", 4], ["2026-11-17", 5], ["2026-11-29", 4], ["2026-12-07", 5], ["2026-12-17", 4]]);
  rev("X-R", "tavrelo.example", "Tavrelo", [["2026-12-01", 1], ["2026-12-06", 2], ["2026-12-12", 1], ["2026-12-18", 2]]);
  rev("Q-R", "quillborn.example", "Quillborn", [["2026-11-11", 4], ["2026-12-12", 4]]);
  rev("O-R", "oskenly.example", "Oskenly", [["2026-11-08", 5], ["2026-12-14", 4]]);

  // Pattern rules (the same for every release; releases differ only in how they read the signals).
  const RULE = { hiringMin: 4, reviewDrop: 0.5, reviewMin: 3, outageDays: 3 };

  // Patterns a correct summary should name, marked by hand with their evidence.
  const GOLD = {
    "Quillborn|Hiring push": ["Q-J2", "Q-J3", "Q-J4", "Q-J5"],
    "Oskenly|Feature launch": ["O-C2"],
    "Oskenly|Pricing change": ["O-P1", "O-P2"],
    "Marrowdesk|Review decline": ["M-R5", "M-R6", "M-R7", "M-R8"] };

  const OPTIONS = {
    window: [["exact", "30 days ending today, both ends counted"], ["drop", "start the day after (29 days)"], ["wide", "today minus 30, both ends (31 days)"]],
    backfill: [["skip", "skip posts that replace someone"], ["count", "count every post"]],
    beta: [["ga", "only GA counts as a launch"], ["any", "beta counts as a launch"]],
    outage: [["aware", "set aside reviews in the 3 days from an outage"], ["naive", "use every review"]],
    pricing: [["plans", "compare plan names and prices"], ["page", "compare the page as shown, order included"]],
    match: [["domain", "match listings by domain"], ["name", "match listings by similar name"]] };
  const LABEL = { window: "Date window", backfill: "Job posts", beta: "Changelog flags", outage: "Reviews near an outage", pricing: "Pricing pages", match: "Review site listings" };
  const CORRECT = { window: "exact", backfill: "skip", beta: "ga", outage: "aware", pricing: "plans", match: "domain" };
  const RELEASES = {
    "Release A": { window: "drop", backfill: "count", beta: "ga", outage: "naive", pricing: "plans", match: "name" },
    "Release B": { window: "wide", backfill: "skip", beta: "any", outage: "aware", pricing: "page", match: "domain" } };

  const lev = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); const d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
    return d[b.length]; };

  function windows(mode) {
    const end = dayNo(TODAY), start = mode === "drop" ? end - SPAN + 2 : mode === "wide" ? end - SPAN : end - SPAN + 1;
    const len = end - start + 1;
    return { start, end, len, bStart: start - SPAN, bEnd: start - 1 };
  }

  function run(cfg) {
    const W = windows(cfg.window), inW = (s) => dayNo(s.date) >= W.start && dayNo(s.date) <= W.end, inB = (s) => dayNo(s.date) >= W.bStart && dayNo(s.date) <= W.bEnd;
    const out = [];
    COMPETITORS.forEach((C) => {
      const own = (s) => s.domain === C.domain || (cfg.match === "name" && s.type === "review" && lev(s.listed, C.name) <= 1);
      const mine = S.filter(own);
      // Hiring push: new roles in one team in the window, at least hiringMin and more than in the 30 days before.
      const jobs = mine.filter((s) => s.type === "job" && (cfg.backfill === "count" || !s.replaces));
      [...new Set(jobs.map((s) => s.team))].forEach((team) => {
        const w = jobs.filter((s) => s.team === team && inW(s)), b = jobs.filter((s) => s.team === team && inB(s));
        if (w.length >= RULE.hiringMin && w.length > b.length) out.push({ comp: C.name, kind: "Hiring push", ev: w.map((s) => s.id), detail: `${w.length} new ${team} roles in the window against ${b.length} in the 30 days before` });
      });
      // Feature launch: a GA changelog entry in the window.
      const launches = mine.filter((s) => s.type === "changelog" && inW(s) && (s.status === "GA" || (cfg.beta === "any" && s.status === "beta")));
      if (launches.length) out.push({ comp: C.name, kind: "Feature launch", ev: launches.map((s) => s.id), detail: launches.map((s) => `${s.feature} (${s.status})`).join(", ") });
      // Pricing change: latest snapshot before the window against latest snapshot in it.
      const snaps = mine.filter((s) => s.type === "pricing").sort((a, b) => dayNo(a.date) - dayNo(b.date));
      const before = snaps.filter((s) => dayNo(s.date) < W.start).pop(), now = snaps.filter(inW).pop();
      if (before && now) {
        const key = (p) => cfg.pricing === "page" ? p.map((x) => x.join(":")).join("|") : p.map((x) => x.join(":")).sort().join("|");
        if (key(before.plans) !== key(now.plans)) {
          const old = Object.fromEntries(before.plans), moved = now.plans.filter(([n, v]) => old[n] !== v);
          out.push({ comp: C.name, kind: "Pricing change", ev: [before.id, now.id], detail: moved.length ? moved.map(([n, v]) => `${n} ${old[n] === undefined ? "new" : old[n]} to ${v} (${old[n] ? (v > old[n] ? "+" : "") + ((100 * (v - old[n])) / old[n]).toFixed(1) + "%" : "new plan"})`).join(", ") : "plans shown in a different order, no price moved" });
        }
      }
      // Review decline: window average at least reviewDrop below the 30 days before.
      const outages = mine.filter((s) => s.type === "outage").map((s) => dayNo(s.date));
      const nearOutage = (s) => cfg.outage === "aware" && outages.some((o) => dayNo(s.date) >= o && dayNo(s.date) < o + RULE.outageDays);
      const rw = mine.filter((s) => s.type === "review" && inW(s) && !nearOutage(s)), rb = mine.filter((s) => s.type === "review" && inB(s));
      if (rw.length >= RULE.reviewMin && rb.length) {
        const aw = rw.reduce((t, s) => t + s.stars, 0) / rw.length, ab = rb.reduce((t, s) => t + s.stars, 0) / rb.length;
        if (ab - aw >= RULE.reviewDrop) out.push({ comp: C.name, kind: "Review decline", ev: rw.map((s) => s.id), detail: `average ${aw.toFixed(2)} stars from ${rw.length} reviews against ${ab.toFixed(2)} from ${rb.length} in the 30 days before` });
      }
    });
    return { W, out };
  }

  function score(cfg) {
    const r = run(cfg), got = Object.fromEntries(r.out.map((p) => [`${p.comp}|${p.kind}`, p]));
    const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
    const invented = Object.keys(got).filter((k) => !GOLD[k]), missed = Object.keys(GOLD).filter((k) => !got[k]);
    const unsupported = Object.keys(GOLD).filter((k) => got[k] && !same(got[k].ev, GOLD[k])), right = Object.keys(GOLD).filter((k) => got[k] && same(got[k].ev, GOLD[k]));
    return { r, got, invented, missed, unsupported, right };
  }

  // Each planted hard case, and the pattern key that shows whether it was read right.
  const CASES = [
    { name: "Backfill hiring", keys: ["Marrowdesk|Hiring push"], note: "5 Marrowdesk support posts, 4 of them replace someone who left." },
    { name: "Beta flag", keys: ["Tavrello|Feature launch"], note: "Tavrello ships Routing rules marked beta." },
    { name: "Outage review spike", keys: ["Brindlewick|Review decline"], note: "Four 1 and 2 star Brindlewick reviews land 8 to 10 Dec, right after a sync outage." },
    { name: "Reordered pricing", keys: ["Quillborn|Pricing change"], note: "Quillborn moves Team ahead of Basic; no price changes." },
    { name: "Near-identical name", keys: ["Tavrello|Review decline"], note: "Low reviews for Tavrelo (tavrelo.example), a different company." },
    { name: "Window boundary", keys: ["Quillborn|Hiring push"], note: "Q-J2 is on 23 Nov, the first day of the window; Q-J1 on 22 Nov is outside it." },
    { name: "Real shifts", keys: ["Oskenly|Feature launch", "Oskenly|Pricing change", "Marrowdesk|Review decline"], note: "A GA launch, a Pro price rise and a steady review slide that should all be named." }];
  const caseOk = (A, c) => c.keys.every((k) => GOLD[k] ? A.right.includes(k) : !A.got[k]);

  let ver = "Release A", custom = Object.assign({}, CORRECT);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const typeName = { job: "Careers page", changelog: "Changelog", pricing: "Pricing page", review: "Review site", outage: "Status page" };
  const sigLine = (s) => s.type === "job" ? `${esc(s.title)} · ${esc(s.team)}${s.replaces ? ` · <span class="pill warn">replaces ${esc(s.replaces)}</span>` : ""}`
    : s.type === "changelog" ? `${esc(s.feature)} · <span class="pill ${s.status === "GA" ? "good" : "info"}">${s.status}</span>`
    : s.type === "pricing" ? s.plans.map(([n, v]) => `${esc(n)} ${v}`).join(" · ")
    : s.type === "review" ? `${"★".repeat(s.stars)}${"☆".repeat(5 - s.stars)} · listed as ${esc(s.listed)}` : esc(s.note);

  function render() {
    $("pzq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("pzq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = score(cfgOf(ver)), W = A.r.W, n = Object.keys(GOLD).length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("pzq-stats").innerHTML = stat(A.invented.length, "invented patterns", A.invented.length) + stat(A.missed.length, "missed shifts", A.missed.length)
      + stat(A.unsupported.length, "patterns with evidence that does not hold", A.unsupported.length)
      + `<div class="card"><div class="stat" style="color:var(--${A.right.length === n && !A.invented.length ? "good" : "warn"})">${A.right.length}<small> / ${n}</small></div><div class="small note">hand-marked patterns named with the right evidence</div></div>`;
    $("pzq-window").innerHTML = `Window read by ${esc(ver)}: <b>${pretty(isoOf(W.start))} to ${pretty(isoOf(W.end))}</b> (${W.len} days); compared with ${pretty(isoOf(W.bStart))} to ${pretty(isoOf(W.bEnd))}. The hand marks use ${pretty(isoOf(dayNo(TODAY) - SPAN + 1))} to ${pretty(TODAY)} (${SPAN} days).`;
    $("pzq-cases").innerHTML = `<div class="label">Planted hard cases</div><table><tbody>${CASES.map((c) => { const ok = caseOk(A, c);
      return `<tr><td><span class="pill ${ok ? "good" : "bad"}">${ok ? "read right" : "wrong"}</span></td><td><b>${c.name}</b><div class="small note">${esc(c.note)}</div></td></tr>`; }).join("")}</tbody></table>`;
    const pat = (p, cls) => `<div class="case ${cls}" style="margin:6px 0"><b>${esc(p.comp)} · ${p.kind}</b><div class="small">${esc(p.detail)}</div><div class="small mono">evidence: ${p.ev.join(", ")}</div></div>`;
    const goldRows = Object.keys(GOLD).map((k) => { const [comp, kind] = k.split("|"); const g = A.got[k];
      const status = A.right.includes(k) ? "pass" : "fail"; return { k, comp, kind, g, status }; });
    $("pzq-compare").innerHTML = `<div class="pzq-split"><div><div class="label">Marked by hand</div>${goldRows.map((x) => `<div class="case ${x.status}" style="margin:6px 0"><b>${esc(x.comp)} · ${x.kind}</b><div class="small mono">evidence: ${GOLD[x.k].join(", ")}</div><div class="small">${x.g ? (x.status === "pass" ? '<span class="pill good">named, same evidence</span>' : `<span class="pill warn">named, evidence ${x.g.ev.join(", ")}</span>`) : '<span class="pill bad">missed</span>'}</div></div>`).join("")}</div>
      <div><div class="label">Reported by ${esc(ver)}</div>${A.r.out.length ? A.r.out.map((p) => { const k = `${p.comp}|${p.kind}`; return pat(p, !GOLD[k] ? "fail" : A.right.includes(k) ? "pass" : "fail") + (!GOLD[k] ? '<div class="small" style="margin:-2px 0 8px"><span class="pill bad">invented</span></div>' : ""); }).join("") : '<p class="note">none</p>'}</div></div>`;
    const W0 = windows("exact");
    $("pzq-streams").innerHTML = COMPETITORS.concat([{ name: "Tavrelo", domain: "tavrelo.example", other: true }]).map((C) => {
      const sig = S.filter((s) => s.domain === C.domain).sort((a, b) => dayNo(a.date) - dayNo(b.date) || a.id.localeCompare(b.id));
      return `<div class="card" style="margin:8px 0"><div class="label">${esc(C.name)} · ${esc(C.domain)}${C.other ? " · not a tracked competitor" : ""}</div><div class="tablewrap"><table><thead><tr><th>Id</th><th>Date</th><th>Source</th><th>Signal</th></tr></thead><tbody>${sig.map((s) => {
        const d = dayNo(s.date), where = d >= W0.start && d <= W0.end ? "" : ' style="opacity:.6"';
        return `<tr${where}><td class="mono">${s.id}</td><td class="mono">${s.date}</td><td>${typeName[s.type]}</td><td>${sigLine(s)}</td></tr>`; }).join("")}</tbody></table></div></div>`; }).join("")
      + `<p class="note">Faded rows fall outside the hand-marked window.</p>`;
  }
  function renderStatic() {
    $("pzq-custom").innerHTML = `<div class="label">Build your own release</div><div class="pzq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="pzq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pzq-rules").innerHTML = `<div class="label">Pattern rules, same for every release</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Hiring push: at least ${RULE.hiringMin} new roles in one team inside the window, and more than in the ${SPAN} days before.</li>
      <li>Feature launch: a changelog entry marked GA inside the window.</li>
      <li>Pricing change: the last snapshot before the window and the last one inside it list different plans or prices.</li>
      <li>Review decline: at least ${RULE.reviewMin} reviews in the window, averaging ${RULE.reviewDrop} stars or more below the ${SPAN} days before.</li></ul>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("pzq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("pzq-c-" + k).onchange = () => { custom[k] = $("pzq-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { S, GOLD, RELEASES, CORRECT, run, score, windows, CASES, caseOk, dayNo, isoOf, TODAY };
})();
