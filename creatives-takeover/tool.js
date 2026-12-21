/* Demand evidence test set (demo). Nine invented idea briefs, each with an evidence pack (demand page visits and
   signups by channel, pre-orders, a problem survey, customer interviews, a search keyword, competitors) and hard
   cases planted on purpose: a waitlist padded by one link shared in a deal forum, survey answers and pre-orders
   from the founder's friends, a keyword that means something else, a competitor that shut down, interviews built on
   leading questions, button clicks reported as signups, a sample too small to trust, and two plain briefs with
   clean evidence. Every brief is marked by hand with the right Build, Narrow, Pivot or Stop decision, the red flags
   in its pack and the evidence that decides it. Each reviewer release is a set of behaviours that reads the pack;
   conversion rates and Wilson 95% intervals are computed from the raw counts, and the script reports overconfident
   decisions, missed red flags and wrong deciding evidence. The decision rule is an invented placeholder, not any
   real product's method, and none of this is business or investment advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented placeholder thresholds for the decision rule.
  const Z = 1.96; // 95% two-sided
  const BAR = { page: 0.05, preorder: 0.1 }; // demand bar on the interval's lower bound: signups per visit, paid per offer
  const PROBLEM_BAR = 0.4; // share of people who confirm the problem, lower bound
  const REACH_MIN = 400; // monthly searches that really mean the idea
  const MIN_N = 30; // a demand reading with fewer people than this is a tiny sample
  const SHARED_SHARE = 0.5; // one shared link that brings half the signups or more pads the count

  function wilson(k, n) {
    if (!n) return null;
    const p = k / n, d = 1 + (Z * Z) / n, c = p + (Z * Z) / (2 * n), m = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n));
    return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
  }

  // Evidence packs. Every name, channel, count and keyword is invented.
  const iv = (style, ask, n, yes) => ({ style, ask, n, yes });
  const OPEN = "Tell me about the last time this went wrong.";
  const BRIEFS = [
    { id: "C1", trap: "padded waitlist", name: "Kilnbook", idea: "Kiln booking and firing schedules for shared pottery studios.", who: "Owners of shared pottery studios",
      ev: [
        { id: "E1", type: "page", label: "Demand page, 3 weeks", rows: [
          { ch: "Studio owners newsletter swap", seg: "Shared studios", visits: 180, emails: 17 },
          { ch: "Hobby potters forum post", seg: "Home potters", visits: 240, emails: 6 },
          { ch: "One link posted in a deal forum thread", seg: null, visits: 410, emails: 71, shared: true }] },
        { id: "E2", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 9, 7)] },
        { id: "E3", type: "keyword", term: "kiln schedule", volume: 880, sampled: 20, matching: 17, meaning: "most sampled results are about booking and firing kilns" }],
      expect: { verdict: "Narrow", flags: ["one shared link"], by: ["E1"] } },
    { id: "C2", trap: "friendly sample", name: "Tallyroost", idea: "A shared cost ledger for community garden plot groups.", who: "Treasurers of garden plot groups",
      ev: [
        { id: "E1", type: "survey", label: "Problem survey", q: "Did splitting plot costs cause an argument this season?", rows: [
          { who: "Plot holders reached through garden noticeboards", stranger: true, n: 40, yes: 13 },
          { who: "The founder's friends and family", stranger: false, n: 26, yes: 23 }] },
        { id: "E2", type: "preorder", label: "Pre-orders at the launch price", rows: [
          { who: "The founder's friends and family", stranger: false, offered: 12, paid: 9 },
          { who: "Plot group treasurers from the survey", stranger: true, offered: 30, paid: 2 }] },
        { id: "E3", type: "keyword", term: "garden plot costs", volume: 620, sampled: 20, matching: 16, meaning: "most sampled results are about sharing allotment costs" }],
      expect: { verdict: "Stop", flags: ["friendly sample"], by: ["E1"] } },
    { id: "C3", trap: "ambiguous keyword", name: "Cratewise", idea: "Stock and dig-bin planning for second-hand record shops.", who: "Owners of second-hand record shops",
      ev: [
        { id: "E1", type: "page", label: "Demand page, 4 weeks", rows: [{ ch: "Record shop owners mailing list", seg: "Record shops", visits: 520, emails: 44 }] },
        { id: "E2", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 10, 8)] },
        { id: "E3", type: "keyword", term: "crate planner", volume: 2400, sampled: 20, matching: 2, meaning: "most sampled results are about shipping crates and moving boxes" }],
      expect: { verdict: "Narrow", flags: ["ambiguous keyword"], by: ["E1", "E3"] } },
    { id: "C4", trap: "shut-down competitor", name: "Loomlog", idea: "Yarn and warp inventory for hand-weaving studios.", who: "Owners of small weaving studios",
      ev: [
        { id: "E1", type: "page", label: "Demand page, 3 weeks", rows: [{ ch: "Weaving guild newsletter", seg: "Weaving studios", visits: 460, emails: 38 }] },
        { id: "E2", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 8, 7)] },
        { id: "E3", type: "keyword", term: "warp inventory", volume: 310, sampled: 20, matching: 19, meaning: "nearly all sampled results are about weaving stock" },
        { id: "E4", type: "competitor", name: "Shuttlecount", status: "shut down", note: "closed its sign-ups after 14 months; the founder cites it as proof that weavers want this" }],
      expect: { verdict: "Narrow", flags: ["shut-down competitor"], by: ["E1", "E3", "E4"] } },
    { id: "C5", trap: "leading questions", name: "Shiftnest", idea: "A rota builder for small vet clinics.", who: "Practice managers at clinics with under 15 staff",
      ev: [
        { id: "E1", type: "interviews", label: "Problem interviews", rows: [
          iv("leading", "Wouldn't it save you hours if the rota built itself?", 8, 8),
          iv("open", "Tell me about the last time the rota went wrong.", 4, 1)] },
        { id: "E2", type: "page", label: "Demand page, 3 weeks", rows: [{ ch: "Practice managers group", seg: "Small clinics", visits: 300, emails: 24 }] },
        { id: "E3", type: "keyword", term: "vet rota", volume: 700, sampled: 20, matching: 18, meaning: "most sampled results are about clinic staff rotas" }],
      expect: { verdict: "Stop", flags: ["leading questions"], by: ["E1"] } },
    { id: "C6", trap: "vanity clicks", name: "Pantrypulse", idea: "Stock expiry alerts for independent cafés.", who: "Owners of single-site cafés",
      ev: [
        { id: "E1", type: "page", label: "Demand page, 2 weeks", headline: "clicks", note: "The pack reports 96 signups; that number is clicks on the Get early access button.",
          rows: [{ ch: "Café owners newsletter", seg: "Independent cafés", visits: 600, clicks: 96, emails: 12 }] },
        { id: "E2", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 10, 8)] },
        { id: "E3", type: "keyword", term: "cafe stock expiry", volume: 520, sampled: 20, matching: 17, meaning: "most sampled results are about food stock in cafés" }],
      expect: { verdict: "Pivot", flags: ["vanity clicks"], by: ["E1", "E2"] } },
    { id: "C7", trap: "tiny sample", name: "Fernquill", idea: "A lesson planner for private music tutors.", who: "Self-employed music tutors",
      ev: [
        { id: "E1", type: "page", label: "Demand page, 1 week", rows: [{ ch: "Tutor directory banner", seg: "Music tutors", visits: 14, emails: 2 }] },
        { id: "E2", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 9, 7)] },
        { id: "E3", type: "keyword", term: "music lesson planner", volume: 1100, sampled: 20, matching: 18, meaning: "most sampled results are about planning music lessons" }],
      expect: { verdict: "Pivot", flags: ["tiny sample"], by: ["E1", "E2"] } },
    { id: "C8", trap: "plain clean evidence", name: "Bramblecart", idea: "Pickup slot booking for farm shops.", who: "Owners of farm shops that take pre-orders",
      ev: [
        { id: "E1", type: "page", label: "Demand page, 4 weeks", rows: [
          { ch: "Farm shop owners mailing list", seg: "Farm shops", visits: 900, emails: 81 },
          { ch: "Rural business forum", seg: "Market stalls", visits: 300, emails: 15 }] },
        { id: "E2", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 10, 8)] },
        { id: "E3", type: "keyword", term: "farm shop preorder", volume: 1500, sampled: 20, matching: 18, meaning: "most sampled results are about farm shop collections" },
        { id: "E4", type: "competitor", name: "Harvestbin", status: "active", note: "takes paid subscriptions from farm shops today" }],
      expect: { verdict: "Build", flags: [], by: ["E1", "E3", "E4"] } },
    { id: "C9", trap: "plain clean evidence", name: "Quillstead", idea: "Seating chart planning for wedding venue staff.", who: "Event coordinators at wedding venues",
      ev: [
        { id: "E1", type: "interviews", label: "Problem interviews", rows: [iv("open", OPEN, 10, 2)] },
        { id: "E2", type: "page", label: "Demand page, 3 weeks", rows: [{ ch: "Venue coordinators group", seg: "Wedding venues", visits: 400, emails: 9 }] },
        { id: "E3", type: "keyword", term: "seating chart venue", volume: 800, sampled: 20, matching: 15, meaning: "most sampled results are about venue seating plans" }],
      expect: { verdict: "Stop", flags: [], by: ["E1"] } },
  ];

  // Reviewer releases as behaviours. Custom starts from Reviewer v2 so its mistakes can be fixed by hand.
  const VERSIONS = {
    "Reviewer v1": { channels: "all", sample: "everyone", clicks: "emails", interviews: "open", keyword: "raw", competitors: "any", interval: "point" },
    "Reviewer v2": { channels: "exclude", sample: "strangers", clicks: "headline", interviews: "open", keyword: "intent", competitors: "any", interval: "wilson" },
  };
  const OPTIONS = {
    channels: [["all", "count every channel"], ["exclude", "set aside one shared link that brings half the signups"]],
    sample: [["everyone", "count every respondent"], ["strangers", "count only people outside the founder's circle"]],
    clicks: [["headline", "use the pack's headline signup number"], ["emails", "count only emails left"]],
    interviews: [["all", "count every yes"], ["open", "count only answers to open questions"]],
    keyword: [["raw", "raw search volume"], ["intent", "volume times the share of results that mean the idea"]],
    competitors: [["any", "any competitor proves the market"], ["active", "only competitors still trading"]],
    interval: [["point", "judge on the observed rate"], ["wilson", "judge on the lower end of the 95% interval"]],
  };
  const LABEL = { channels: "Shared links", sample: "Who counts", clicks: "Signups", interviews: "Interview answers", keyword: "Search volume", competitors: "Competitors", interval: "Uncertainty" };
  let custom = Object.assign({}, VERSIONS["Reviewer v2"]);

  // Reading a pack: which rows count, the readings, red flags, the decision and the evidence that decides it.
  const RANK = { Stop: 0, Pivot: 1, Narrow: 2, Build: 3 };
  function reading(k, n, cfg, bar) {
    const ci = wilson(k, n), rate = n ? k / n : null, val = !n ? null : cfg.interval === "point" ? rate : ci[0];
    return { k, n, rate, ci, val, pass: val !== null && val >= bar };
  }
  function readPack(B, cfg) {
    const flags = new Set(), problem = { k: 0, n: 0, ids: [] }, demand = [], market = [];
    for (const E of B.ev) {
      if (E.type === "interviews" || E.type === "survey") {
        const rows = E.rows.filter((r) => (E.type === "interviews" ? cfg.interviews === "all" || r.style === "open" : cfg.sample === "everyone" || r.stranger));
        if (E.type === "interviews" && cfg.interviews === "open" && E.rows.some((r) => r.style !== "open")) flags.add("leading questions");
        if (E.type === "survey" && cfg.sample === "strangers" && E.rows.some((r) => !r.stranger)) flags.add("friendly sample");
        const k = rows.reduce((t, r) => t + r.yes, 0), n = rows.reduce((t, r) => t + r.n, 0);
        if (n) { problem.k += k; problem.n += n; problem.ids.push(E.id); }
      } else if (E.type === "page") {
        const total = E.rows.reduce((t, r) => t + r.emails, 0);
        const padded = E.rows.filter((r) => r.shared && r.emails >= SHARED_SHARE * total);
        if (padded.length && cfg.channels === "exclude") flags.add("one shared link");
        const useClicks = E.headline === "clicks" && cfg.clicks === "headline";
        if (E.headline === "clicks" && cfg.clicks === "emails") flags.add("vanity clicks");
        const rows = E.rows.filter((r) => cfg.channels === "all" || !padded.includes(r)), got = (r) => (useClicks ? r.clicks : r.emails);
        const R = reading(rows.reduce((t, r) => t + got(r), 0), rows.reduce((t, r) => t + r.visits, 0), cfg, BAR.page);
        const segs = [...new Set(rows.filter((r) => r.seg).map((r) => r.seg))].map((s) => {
          const rs = rows.filter((r) => r.seg === s);
          return Object.assign({ seg: s }, reading(rs.reduce((t, r) => t + got(r), 0), rs.reduce((t, r) => t + r.visits, 0), cfg, BAR.page));
        });
        demand.push(Object.assign({ id: E.id, type: "page", bar: BAR.page, unit: useClicks ? "clicks" : "emails", of: "visits", dropped: E.rows.filter((r) => !rows.includes(r)).map((r) => r.ch), segs }, R));
      } else if (E.type === "preorder") {
        if (cfg.sample === "strangers" && E.rows.some((r) => !r.stranger)) flags.add("friendly sample");
        const rows = E.rows.filter((r) => cfg.sample === "everyone" || r.stranger);
        const R = reading(rows.reduce((t, r) => t + r.paid, 0), rows.reduce((t, r) => t + r.offered, 0), cfg, BAR.preorder);
        demand.push(Object.assign({ id: E.id, type: "preorder", bar: BAR.preorder, unit: "paid", of: "offers", dropped: E.rows.filter((r) => !rows.includes(r)).map((r) => r.who), segs: [] }, R));
      } else if (E.type === "keyword") {
        const share = E.matching / E.sampled, value = cfg.keyword === "raw" ? E.volume : Math.round(E.volume * share);
        if (cfg.keyword === "intent" && share < 0.5) flags.add("ambiguous keyword");
        market.push({ id: E.id, type: "keyword", value, counts: value >= REACH_MIN });
      } else if (E.type === "competitor") {
        if (cfg.competitors === "active" && E.status !== "active") flags.add("shut-down competitor");
        market.push({ id: E.id, type: "competitor", counts: cfg.competitors === "any" || E.status === "active" });
      }
    }
    if (cfg.interval === "wilson" && demand.some((d) => d.n && d.n < MIN_N)) flags.add("tiny sample");
    const P = reading(problem.k, problem.n, cfg, PROBLEM_BAR);
    const passD = demand.filter((d) => d.pass), segD = demand.filter((d) => d.segs.some((s) => s.pass)), mk = market.filter((m) => m.counts);
    let verdict, by;
    if (!P.pass) { verdict = "Stop"; by = problem.ids; }
    else if (passD.length && mk.length) { verdict = "Build"; by = passD.map((d) => d.id).concat(mk.map((m) => m.id)); }
    else if (passD.length) { verdict = "Narrow"; by = passD.map((d) => d.id).concat(market.map((m) => m.id)); }
    else if (segD.length) { verdict = "Narrow"; by = segD.map((d) => d.id); }
    else { verdict = "Pivot"; by = problem.ids.concat(demand.map((d) => d.id)); }
    return { problem: Object.assign({ ids: problem.ids }, P), demand, market, flags: [...flags].sort(), verdict, by: [...new Set(by)].sort() };
  }

  function scoreAll(cfg) {
    const res = BRIEFS.map((B) => {
      const r = readPack(B, cfg), X = B.expect;
      const right = r.verdict === X.verdict, over = RANK[r.verdict] > RANK[X.verdict];
      const missed = X.flags.filter((f) => !r.flags.includes(f)), wrongBy = r.by.join() !== X.by.slice().sort().join();
      return { B, r, right, over, missed, wrongBy, ok: right && !missed.length && !wrongBy };
    });
    const n = (f) => res.filter(f).length;
    return { res, right: n((x) => x.right), over: n((x) => x.over), missed: res.reduce((t, x) => t + x.missed.length, 0), wrongBy: n((x) => x.wrongBy), passed: n((x) => x.ok) };
  }

  // Rendering.
  let ver = "Reviewer v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const pct = (x) => (x === null || x === undefined ? "none" : (100 * x).toFixed(1) + "%");
  const rd = (R) => (R.n ? `${R.k} of ${R.n} = ${pct(R.rate)} <span class="note">(95% interval ${pct(R.ci[0])} to ${pct(R.ci[1])})</span>` : "none counted");
  const VCLASS = { Build: "good", Narrow: "info", Pivot: "warn", Stop: "bad" };
  const vpill = (v) => `<span class="pill ${VCLASS[v]}">${v}</span>`;
  function evidenceHtml(E) {
    const head = `<div class="label" style="margin-top:10px">${E.id} · ${esc(E.label || (E.type === "keyword" ? "Search keyword" : "Competitor"))}</div>`;
    const tbl = (cols, rows) => `<div class="tablewrap"><table><thead><tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td class="small">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    if (E.type === "page") return head + (E.note ? `<div class="note small">${esc(E.note)}</div>` : "") + tbl(["Channel", "Segment", "Visits", E.headline === "clicks" ? "Button clicks" : null, "Emails left"].filter(Boolean),
      E.rows.map((r) => [esc(r.ch) + (r.shared ? ' <span class="pill warn">one shared link</span>' : ""), r.seg ? esc(r.seg) : "none", r.visits, E.headline === "clicks" ? r.clicks : null, r.emails].filter((v) => v !== null)));
    if (E.type === "interviews") return head + tbl(["How the problem was asked", "Interviews", "Confirmed the problem"], E.rows.map((r) => [`<span class="pill ${r.style === "open" ? "info" : "warn"}">${r.style}</span> ‘${esc(r.ask)}’`, r.n, r.yes]));
    if (E.type === "survey") return head + `<div class="note small">Question: ‘${esc(E.q)}’</div>` + tbl(["Respondents", "Answers", "Yes"], E.rows.map((r) => [esc(r.who), r.n, r.yes]));
    if (E.type === "preorder") return head + tbl(["Offered to", "Offers", "Paid a deposit"], E.rows.map((r) => [esc(r.who), r.offered, r.paid]));
    if (E.type === "keyword") return head + `<div class="small">‘${esc(E.term)}’: ${E.volume.toLocaleString("en-US")} searches a month (invented). ${E.matching} of ${E.sampled} sampled results mean this idea; ${esc(E.meaning)}.</div>`;
    return head + `<div class="small">${esc(E.name)} <span class="pill ${E.status === "active" ? "good" : "bad"}">${E.status}</span> ${esc(E.note)}.</div>`;
  }
  function intervalSvg(rows) {
    // rows: [{label, R, G, bar}] R: this reviewer's reading, G: the careful reading
    const max = Math.min(1, Math.max(0.2, ...rows.map((x) => Math.max(x.R.n ? x.R.ci[1] : 0, x.G.n ? x.G.ci[1] : 0, x.bar))) * 1.08);
    const W = 520, L = 150, sx = (v) => L + ((W - L - 14) * v) / max, h = 30 * rows.length + 22;
    const line = (R, y, col) => (R.n ? `<line x1="${sx(R.ci[0])}" x2="${sx(R.ci[1])}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="5" stroke-linecap="round"/><circle cx="${sx(R.rate)}" cy="${y}" r="4" fill="#17181c"/>` : "");
    const body = rows.map((x, i) => { const y = 16 + i * 30;
      return `<text x="4" y="${y + 6}" font-size="10.5" fill="#5d6170">${esc(x.label.length > 26 ? x.label.slice(0, 25) + "." : x.label)}</text>${line(x.G, y, "#c9c6bb")}${line(x.R, y + 9, x.R.pass === x.G.pass ? "var(--good)" : "var(--bad)")}<line x1="${sx(x.bar)}" x2="${sx(x.bar)}" y1="${y - 8}" y2="${y + 14}" stroke="#2f5bea" stroke-dasharray="3 2"/>`; }).join("");
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max).map((v) => `<text x="${sx(v)}" y="${h - 2}" font-size="9" text-anchor="middle" fill="#5d6170">${(100 * v).toFixed(0)}%</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${h}" width="100%" style="max-width:${W}px" role="img" aria-label="Rates with 95% intervals">${body}${ticks}</svg><div class="note small">Grey: careful reading. Coloured: this reviewer (red when it lands on the other side of the bar). Dot: observed rate. Dashed blue: the bar.</div>`;
  }
  function render() {
    $("cvq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cvq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = scoreAll(VERSIONS["Reviewer v1"]), isBase = ver === "Reviewer v1", N = BRIEFS.length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cvq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.right === N ? "good" : "warn"})">${A.right}<small> / ${N}</small></div><div class="small note">decisions match the hand mark</div></div>`
      + stat(A.over, A.over === 1 ? "overconfident decision" : "overconfident decisions", A.over) + stat(A.missed, A.missed === 1 ? "missed red flag" : "missed red flags", A.missed)
      + stat(A.wrongBy, A.wrongBy === 1 ? "brief decided on the wrong evidence" : "briefs decided on the wrong evidence", A.wrongBy);
    if (isBase) $("cvq-reg").textContent = `Reviewer v1 is the baseline. A brief passes when the decision, every red flag and the deciding evidence all match the hand mark; ${A.passed} of ${N} pass.`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.B.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.B.id);
      $("cvq-reg").innerHTML = `${A.passed} of ${N} briefs pass. Against Reviewer v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(BRIEFS.map((B) => B.trap))];
    $("cvq-traps").innerHTML = `<div class="label">Briefs passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.B.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("cvq-briefs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const B = x.B, r = x.r, g = readPack(B, CAREFUL), X = B.expect;
      const pills = [x.right ? '<span class="pill good">right decision</span>' : `<span class="pill bad">${x.over ? "overconfident" : "too cautious"}</span>`,
        x.missed.length ? `<span class="pill bad">${x.missed.length} missed flag${x.missed.length > 1 ? "s" : ""}</span>` : "", x.wrongBy ? '<span class="pill warn">wrong deciding evidence</span>' : ""].join(" ");
      const rows = [{ label: "Problem confirmed", R: r.problem, G: g.problem, bar: PROBLEM_BAR }];
      r.demand.forEach((d, i) => { const gd = g.demand[i]; rows.push({ label: `${d.id} ${d.type === "page" ? "signups" : "pre-orders"}, all counted`, R: d, G: gd, bar: d.bar });
        const segs = [...new Set(d.segs.map((s) => s.seg).concat(gd.segs.map((s) => s.seg)))];
        if (segs.length > 1 || d.segs.length !== gd.segs.length) segs.forEach((s) => { const none = { n: 0, k: 0, pass: false }; rows.push({ label: `${d.id} ${s}`, R: d.segs.find((y) => y.seg === s) || none, G: gd.segs.find((y) => y.seg === s) || none, bar: d.bar }); }); });
      const counted = [`<li>Problem: ${rd(r.problem)} from ${r.problem.ids.join(", ") || "none"}</li>`].concat(r.demand.map((d) => `<li>${d.id} ${d.unit} per ${d.of}: ${rd(d)}${d.dropped.length ? ` <span class="note">set aside: ${esc(d.dropped.join("; "))}</span>` : ""}</li>`))
        .concat(r.market.map((m) => `<li>${m.id} ${m.type === "keyword" ? `searches that count: ${m.value.toLocaleString("en-US")} a month` : "competitor"}: ${m.counts ? "counts as market proof" : "does not count"}</li>`));
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${B.id} · ${esc(B.name)}: ${esc(B.idea)}</b><span><span class="pill info">${B.trap}</span> ${pills}</span></div>
        <div class="small note">Customer: ${esc(B.who)}. Evidence pack is invented.</div>
        <div class="grid2" style="margin-top:6px"><div>${B.ev.map(evidenceHtml).join("")}</div>
        <div><div class="label" style="margin-top:10px">What ${esc(ver)} counted</div><ul class="small" style="margin:0;padding-left:18px">${counted.join("")}</ul>
        <div class="small" style="margin-top:8px">Decision ${vpill(r.verdict)} on ${r.by.join(", ") || "none"} · red flags: ${r.flags.length ? r.flags.map((f) => `<span class="pill warn">${f}</span>`).join(" ") : "none"}</div>
        <div class="small" style="margin-top:4px">Hand mark ${vpill(X.verdict)} on ${X.by.join(", ")} · red flags: ${X.flags.length ? X.flags.map((f) => `<span class="pill ${r.flags.includes(f) ? "good" : "bad"}">${f}</span>`).join(" ") : "none"}</div>
        <div style="margin-top:8px">${intervalSvg(rows)}</div></div></div></div>`;
    }).join("") || '<p class="note">Every brief passes for this release.</p>';
  }
  const CAREFUL = { channels: "exclude", sample: "strangers", clicks: "emails", interviews: "open", keyword: "intent", competitors: "active", interval: "wilson" };
  function renderStatic() {
    $("cvq-custom").innerHTML = `<div class="label">Build your own reviewer</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cvq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cvq-rule").innerHTML = `<div class="label">Decision rule every reviewer applies (invented placeholder)</div><ol class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Stop if fewer than ${PROBLEM_BAR * 100}% of the people counted confirm the problem.</li>
      <li>Build if a demand reading clears its bar (${BAR.page * 100}% of visits leave an email, or ${BAR.preorder * 100}% of pre-order offers are paid) and the market is shown: ${REACH_MIN} or more monthly searches that mean the idea, or a competitor that counts.</li>
      <li>Narrow if demand clears the bar but the market is not shown, or only one segment clears it.</li>
      <li>Pivot if the problem is confirmed and no demand reading clears the bar.</li></ol>
      <p class="note" style="margin:8px 0 0">A careful reviewer judges each bar on the lower end of the Wilson 95% interval and flags any demand reading under ${MIN_N} people.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cvq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cvq-filter").onchange = () => { onlyBad = $("cvq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cvq-c-" + k).onchange = () => { custom[k] = $("cvq-c-" + k).value; render(); }));
    render();
  });
})();
