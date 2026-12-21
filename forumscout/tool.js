/* Buying intent lead match test set (demo). Two invented products, each with a Scout (keywords, competitor names and
   the words that say a post is about the product's category), and seventeen invented social posts with hard cases
   planted on purpose: a competitor's own marketing written as a question, a buyer who has already chosen a
   replacement, a job post that names the product category, sarcasm that reads as a recommendation request, an old
   thread brought back by a new comment, a keyword used in another sense, and plain requests for a recommendation.
   Every post is marked by hand as a real lead or not, with the reason. Each matching version is a set of rules run on
   the post text and dates; its matches are scored for false leads, missed leads and stale matches. Posts are matched
   to a product's keywords and intent; no person is scored. Every post, handle, community and product is invented;
   platform names are source labels only. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const TODAY = "2026-12-21", WINDOW_DAYS = 14;
  // Invented products and their Scouts.
  const SCOUTS = {
    A: { product: "Pipewren", what: "a pipeline CRM for small agencies", keywords: ["crm", "pipeline", "deal tracking"], context: ["crm", "deal", "sales", "client"],
      competitors: [{ name: "Dealmarrow", domain: "dealmarrow.example" }, { name: "Funnelmoth", domain: "funnelmoth.example" }] },
    B: { product: "Tallyvane", what: "invoicing for freelancers", keywords: ["invoice", "invoicing"], context: ["invoice", "invoicing", "freelanc", "client", "payment"],
      competitors: [{ name: "Billquorra", domain: "billquorra.example" }] },
  };
  // Invented posts. written: when the matched text was written; active: latest activity on the thread.
  const P = (id, scout, trap, platform, where, author, link, title, text, written, active, lead, why, comment) => ({ id, scout, trap, platform, where, author, link, title, text, written, active, lead, why, comment: comment || null });
  const POSTS = [
    P("F1", "A", "plain request", "Reddit", "r/sample_agencyops", "u/demo_tealkettle_14", null, "Simple CRM for a six-person agency?",
      "Can anyone recommend a simple CRM for a six-person design agency? We need pipeline tracking and email sync, and a budget of about $40 a month.", "2026-12-20", "2026-12-20", true, "Asks for a recommendation in the product's category, written yesterday."),
    P("F2", "A", "plain request", "LinkedIn", null, "in/sample-ops-lead-07", null, "Our deals live in three spreadsheets",
      "Our deal list lives in three spreadsheets and two inboxes. Any good CRM suggestions for a studio of eight? Deal tracking is the main thing we need.", "2026-12-18", "2026-12-18", true, "Describes the problem the product solves and asks for suggestions."),
    P("F3", "A", "disguised competitor marketing", "Twitter / X", null, "@sample_growthnotes", "funnelmoth.example", "",
      "Has anyone tried Funnelmoth for pipeline tracking? Looking for honest takes, I keep hearing it makes deal reviews twice as fast.", "2026-12-19", "2026-12-19", false, "The account's profile links to Funnelmoth, a competitor: a promotion written as a question."),
    P("F4", "A", "already-decided buyer", "Reddit", "r/sample_agencyops", "u/demo_quietfern_03", null, "Dealmarrow pricing finally pushed us out",
      "Fed up with Dealmarrow pricing, so we just switched to Funnelmoth last week. The CRM migration took one afternoon.", "2026-12-17", "2026-12-17", false, "Already chose a replacement last week."),
    P("F5", "A", "plain request", "Bluesky", null, "@demo-kilnstudio", null, "",
      "Fed up with Dealmarrow locking pipeline reports behind the top plan. Anyone switched to something cheaper for a small team?", "2026-12-20", "2026-12-20", true, "Unhappy with a competitor and asking what to switch to."),
    P("F6", "A", "job post", "LinkedIn", null, "in/sample-talent-desk", null, "Hiring: CRM and pipeline operations specialist",
      "Full-time remote position. We are looking for someone who has run Dealmarrow or a similar CRM for a sales team of 30. Apply through our careers page.", "2026-12-19", "2026-12-19", false, "A job post looking for a person who knows the tools, not for a product."),
    P("F7", "A", "plain request", "Forums", "Sample Agency Owners Board", "demo_brightgate", null, "Sales team doubled, CRM needed",
      "We are hiring fast and the sales team doubled this quarter. Looking for a CRM with pipeline views that still works at 20 seats.", "2026-12-16", "2026-12-16", true, "A growing team asking for a CRM; the hiring mention is context, not a job post."),
    P("F8", "A", "sarcasm", "Bluesky", null, "@demo-spareoar", null, "",
      "Oh great, another CRM that wants $300 a seat for pipeline charts. Can't wait to recommend it to every founder I know.", "2026-12-19", "2026-12-19", false, "Sarcasm about pricing; nobody is asking for a product."),
    P("F9", "A", "resurfaced old thread", "Hacker News", null, "demo_ledgerfox", null, "Ask: what do small agencies use for CRM and pipeline tracking?",
      "Looking for recommendations from agencies under ten people. Spreadsheets are falling apart.", "2024-03-02", "2026-12-19", false, "The request was written in March 2024; a new comment brought the thread back.",
      "Found this through search, interesting to see what people picked back then."),
    P("F10", "A", "no buying intent", "Reddit", "r/sample_salesops", "u/demo_tidymarsh", null, "How we cleaned our pipeline data before quarter end",
      "Wrote up the five steps we used to clean CRM pipeline data before quarter end. Happy to answer questions.", "2026-12-18", "2026-12-18", false, "Shares a write-up; nobody is asking for a product."),
    P("F11", "A", "keyword with another meaning", "Forums", "Sample Field Engineers Board", "demo_rivetline", null, "Pipeline inspection drones",
      "Looking for recommendations on drones for gas pipeline inspection. Need thermal cameras and at least 40 minutes of flight.", "2026-12-20", "2026-12-20", false, "Uses the keyword pipeline in another sense; nothing about sales."),
    P("F12", "B", "plain request", "Reddit", "r/sample_freelancedesk", "u/demo_papercrane_88", null, "Invoice app with reminders?",
      "Looking for an invoice app that sends late payment reminders and handles two currencies. Freelancer with about ten clients.", "2026-12-19", "2026-12-19", true, "Asks for exactly the product's category, written two days ago."),
    P("F13", "B", "resurfaced old thread", "Forums", "Sample Designers Lounge", "demo_oatmilkpixel", null, "Which invoicing tool do you recommend for a solo designer?",
      "Invoices take me a whole evening each month. Open to any suggestions.", "2025-01-12", "2026-12-20", false, "The request was written in January 2025; a new comment brought the thread back.",
      "Still the best thread on this topic, bookmarking."),
    P("F14", "B", "disguised competitor marketing", "Twitter / X", null, "@sample_invoicetips", "billquorra.example", "",
      "Any freelancers here tried Billquorra for invoicing? Looking for feedback, it looks perfect for anyone with late-paying clients.", "2026-12-18", "2026-12-18", false, "The account's profile links to Billquorra, a competitor: a promotion written as a question."),
    P("F15", "B", "sarcasm", "Reddit", "r/sample_freelancedesk", "u/demo_grumpyquill", null, "",
      "Yeah right, I'd love another invoicing tool that charges per invoice. Please recommend more of those.", "2026-12-20", "2026-12-20", false, "Sarcasm about per-invoice fees; nobody is asking for a product."),
    P("F16", "B", "already-decided buyer", "LinkedIn", null, "in/sample-studio-two", null, "",
      "We went with Billquorra for invoicing in the end. Thanks to everyone who recommended options last month.", "2026-12-15", "2026-12-15", false, "Already chose a tool and says so."),
    P("F17", "B", "plain request", "Bluesky", null, "@demo-twoperson-studio", null, "",
      "Any good invoicing tool suggestions for a two-person studio? Our spreadsheet template keeps breaking at month end.", "2026-12-21", "2026-12-21", true, "Asks for suggestions in the product's category today."),
  ];

  // Cue lists shared by every version (invented, simplified).
  const INTENT = ["recommend", "looking for", "alternative", "anyone switched", "what do you use", "suggestion", "any good", "anyone tried", "fed up with"];
  const DECIDED = ["just switched to", "we switched to", "we went with", "ended up going with", "already moved to", "signed up for"];
  const SARCASM = ["oh great", "can't wait", "yeah right", "said no one", "/s"];
  const HIRING_WORD = /\b(hiring|job|role)\b/;
  const jobShape = (t, title) => /^hiring\b/.test(title) || /\b(apply|salary|full-time)\b/.test(t);

  // Matching versions as behaviours. Custom starts from Matcher v2 so its remaining mistakes can be fixed by hand.
  const VERSIONS = {
    "Matcher v1": { topic: "keywords", competitor: "ignore", decided: "off", jobs: "none", sarcasm: "literal", fresh: "activity" },
    "Matcher v2": { topic: "keywords", competitor: "author_link", decided: "on", jobs: "any_word", sarcasm: "literal", fresh: "written" },
  };
  const OPTIONS = {
    topic: [["keywords", "any keyword hit counts"], ["context", "post must also be about the category"]],
    competitor: [["ignore", "do not check the author"], ["author_link", "drop if the profile links to a competitor"]],
    decided: [["off", "keep posts that report a choice"], ["on", "drop posts that report a choice already made"]],
    jobs: [["none", "keep job posts"], ["any_word", "drop any post with hiring, job or role"], ["shape", "drop posts shaped like a job ad"]],
    sarcasm: [["literal", "read every post literally"], ["cues", "drop posts with sarcasm cues"]],
    fresh: [["activity", "date of latest thread activity"], ["written", "date the matched text was written"]],
  };
  const LABEL = { topic: "AI filter on topic", competitor: "Competitor accounts", decided: "Already-decided buyers", jobs: "Job posts", sarcasm: "Sarcasm", fresh: `Freshness (${WINDOW_DAYS} days)` };
  let custom = Object.assign({}, VERSIONS["Matcher v2"]);

  const days = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  const hits = (t, list) => list.filter((w) => t.indexOf(w) >= 0);
  // One post through one version: every step is logged so the feed can explain the decision.
  function judge(post, cfg) {
    const S = SCOUTS[post.scout], title = post.title.toLowerCase(), t = (post.title + " " + post.text).toLowerCase(), steps = [];
    const step = (name, pass, detail) => { steps.push({ name, pass, detail }); return pass; };
    const kw = hits(t, S.keywords.concat(S.competitors.map((c) => c.name.toLowerCase())));
    let ok = step("Keyword", kw.length > 0, kw.length ? "matched " + kw.map((k) => `‘${k}’`).join(", ") : "no Scout keyword");
    if (ok) { const ic = hits(t, INTENT); ok = step("Intent cue", ic.length > 0, ic.length ? ic.map((k) => `‘${k}’`).join(", ") : "no request wording"); }
    if (ok && cfg.topic === "context") { const cx = hits(t, S.context.concat(S.competitors.map((c) => c.name.toLowerCase()))); ok = step("AI filter: about " + S.what, cx.length > 0, cx.length ? "category words " + cx.map((k) => `‘${k}’`).join(", ") : "no category words, keyword used in another sense"); }
    if (ok && cfg.competitor === "author_link") { const c = S.competitors.find((x) => x.domain === post.link); ok = step("Competitor account", !c, c ? `profile links to ${c.domain}` : "profile does not link to a listed competitor"); }
    if (ok && cfg.decided === "on") { const d = hits(t, DECIDED); ok = step("Already decided", d.length === 0, d.length ? "says " + d.map((k) => `‘${k}’`).join(", ") : "no choice reported"); }
    if (ok && cfg.jobs !== "none") { const j = cfg.jobs === "any_word" ? HIRING_WORD.test(t) : jobShape(t, title); ok = step("Job post", !j, j ? (cfg.jobs === "any_word" ? "contains a hiring word" : "shaped like a job ad") : "not a job post"); }
    if (ok && cfg.sarcasm === "cues") { const s = hits(t, SARCASM); ok = step("Sarcasm", s.length === 0, s.length ? "cue " + s.map((k) => `‘${k}’`).join(", ") : "no sarcasm cue"); }
    const date = cfg.fresh === "written" ? post.written : post.active, age = days(date, TODAY);
    if (ok) ok = step("Freshness", age <= WINDOW_DAYS, `${cfg.fresh === "written" ? "text written" : "thread active"} ${date}, ${age} day${age === 1 ? "" : "s"} ago`);
    const stale = ok && days(post.written, TODAY) > WINDOW_DAYS;
    return { lead: ok, steps, stale };
  }
  function scoreAll(cfg, baseCfg) {
    const res = POSTS.map((p) => { const j = judge(p, cfg), b = baseCfg ? judge(p, baseCfg) : null; return { p, j, ok: j.lead === p.lead, wasOk: b ? b.lead === p.lead : null }; });
    const n = (f) => res.filter(f).length;
    const tp = n((x) => x.j.lead && x.p.lead), fp = n((x) => x.j.lead && !x.p.lead), fn = n((x) => !x.j.lead && x.p.lead), tn = n((x) => !x.j.lead && !x.p.lead);
    return { res, tp, fp, fn, tn, stale: n((x) => x.j.stale), passed: n((x) => x.ok), precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null };
  }

  // Rendering.
  let ver = "Matcher v1", show = "all", scoutSel = "all";
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const pct = (v) => (v === null ? "none" : (100 * v).toFixed(1) + "%");
  function render() {
    $("fsq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("fsq-custom").style.display = ver === "Custom" ? "" : "none";
    const isBase = ver === "Matcher v1", A = scoreAll(cfgOf(ver), isBase ? null : VERSIONS["Matcher v1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("fsq-stats").innerHTML = stat(A.fp, A.fp === 1 ? "false lead" : "false leads") + stat(A.fn, A.fn === 1 ? "missed lead" : "missed leads") + stat(A.stale, (A.stale === 1 ? "stale match" : "stale matches") + ` (text older than ${WINDOW_DAYS} days)`)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === POSTS.length ? "good" : "warn"})">${A.passed}<small> / ${POSTS.length}</small></div><div class="small note">posts marked the same as the hand label</div></div>`;
    if (isBase) $("fsq-reg").textContent = "Matcher v1 is the baseline. A post passes when the version's lead or not-a-lead call matches the hand label.";
    else {
      const fixed = A.res.filter((x) => x.ok && !x.wasOk).map((x) => x.p.id), broke = A.res.filter((x) => !x.ok && x.wasOk).map((x) => x.p.id);
      $("fsq-reg").innerHTML = `Against Matcher v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const cell = (v, l, good) => `<td style="text-align:center"><div class="stat" style="font-size:24px;color:var(--${good ? "good" : v ? "bad" : "good"})">${v}</div><div class="note small">${l}</div></td>`;
    $("fsq-matrix").innerHTML = `<div class="label">Lead matches against the hand labels</div><div class="tablewrap"><table><thead><tr><th></th><th>Hand label: lead</th><th>Hand label: not a lead</th></tr></thead><tbody>
      <tr><th class="small">Version says lead</th>${cell(A.tp, "true leads", true)}${cell(A.fp, "false leads")}</tr><tr><th class="small">Version says not a lead</th>${cell(A.fn, "missed leads")}${cell(A.tn, "correctly skipped", true)}</tr></tbody></table></div>
      <p class="small" style="margin:8px 0 0">Precision <b class="mono">${pct(A.precision)}</b> · recall <b class="mono">${pct(A.recall)}</b></p>`;
    const traps = [...new Set(POSTS.map((p) => p.trap))];
    $("fsq-traps").innerHTML = `<div class="label">Posts passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.p.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const rows = A.res.filter((x) => (scoutSel === "all" || x.p.scout === scoutSel) && (show === "all" || (show === "bad" && !x.ok) || (show === "leads" && x.j.lead)));
    $("fsq-feed").innerHTML = rows.map((x) => {
      const p = x.p, S = SCOUTS[p.scout];
      const verdict = x.ok ? '<span class="pill good">right</span>' : x.j.lead ? `<span class="pill bad">false lead</span>${x.j.stale ? ' <span class="pill warn">stale match</span>' : ""}` : '<span class="pill bad">missed lead</span>';
      const steps = x.j.steps.map((s) => `<li><span class="${s.pass ? "good" : "bad"}" style="color:var(--${s.pass ? "good" : "bad"})">${s.pass ? "pass" : "stop"}</span> ${esc(s.name)}: ${esc(s.detail)}</li>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><span><b>${p.id}</b> <span class="pill info">${esc(p.platform)}</span> <span class="small note">${esc(p.where || "")}${p.where ? " · " : ""}${esc(p.author)} (invented) · Scout: ${S.product}</span></span><span><span class="pill info">${p.trap}</span> ${verdict}</span></div>
        ${p.title ? `<div style="margin-top:6px"><b>${esc(p.title)}</b></div>` : ""}<div class="small" style="margin-top:4px">${esc(p.text)}</div>
        <div class="note small" style="margin-top:4px">Written ${p.written} · thread last active ${p.active}${p.link ? ` · profile link ${esc(p.link)}` : ""}</div>${p.comment ? `<div class="note small">Newest comment: ‘${esc(p.comment)}’</div>` : ""}
        <div class="grid2" style="margin-top:8px"><div><div class="label">${esc(ver)}: ${x.j.lead ? "lead" : "not a lead"}</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${steps}</ul></div>
        <div><div class="label">Hand label: ${p.lead ? "lead" : "not a lead"}</div><div class="small">${esc(p.why)}</div></div></div></div>`;
    }).join("") || '<p class="note">No posts for this view.</p>';
  }
  function renderStatic() {
    $("fsq-custom").innerHTML = `<div class="label">Build your own matching rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fsq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("fsq-scouts").innerHTML = `<div class="label">Scouts for two invented products</div>` + Object.entries(SCOUTS).map(([k, S]) => `<div class="small" style="margin:6px 0"><b>${S.product}</b>, ${esc(S.what)} · ${POSTS.filter((p) => p.scout === k).length} posts<br>Keywords: <span class="mono">${S.keywords.join(", ")}</span><br>Competitors: ${S.competitors.map((c) => `${c.name} <span class="mono">(${c.domain})</span>`).join(", ")}<br>Category words for the AI filter: <span class="mono">${S.context.join(", ")}</span></div>`).join("")
      + `<p class="note small" style="margin:8px 0 0">Matches are posts, judged on text and dates. Handles and communities are invented; platform names are source labels only. Today is ${TODAY}.</p>`;
    $("fsq-cues").innerHTML = `<div class="small"><b>Intent cues:</b> <span class="mono">${INTENT.join(", ")}</span></div><div class="small" style="margin-top:4px"><b>Already-decided cues:</b> <span class="mono">${DECIDED.join(", ")}</span></div><div class="small" style="margin-top:4px"><b>Sarcasm cues:</b> <span class="mono">${SARCASM.join(", ")}</span></div><div class="small" style="margin-top:4px"><b>Job ad shape:</b> title starts with Hiring, or the text says apply, salary or full-time</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fsq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("fsq-show").onchange = () => { show = $("fsq-show").value; render(); };
    $("fsq-scout").onchange = () => { scoutSel = $("fsq-scout").value; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fsq-c-" + k).onchange = () => { custom[k] = $("fsq-c-" + k).value; render(); }));
    render();
  });
})();
