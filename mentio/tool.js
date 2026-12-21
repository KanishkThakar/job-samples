/* Mention relevance and intent scoring test set (demo). Twelve invented posts from several platforms, scored against
   a written description of an invented company, with hard cases planted on purpose: a brand name that is also a
   common word, a sarcastic thank-you, competitor praise that asks for an alternative, a review that mixes English
   and Spanish, a bug report that is also a buying signal, and plain mentions that should score simply. Every post is
   marked by hand with kept or dropped, sentiment and intent labels. Each scoring build is a set of behaviours run by
   a small lexicon scorer in the browser; results are compared with the hand labels and reported as false alerts,
   missed leads and sentiment flips. Posts score text only, never the people who wrote them.
   Every post, account, company and community here is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented company context and tracked keywords.
  const CONTEXT = "Driftwood is an uptime monitor and status page tool for small dev teams: API checks, alerts, webhooks and incident pages.";
  const KEYWORDS = { driftwood: "own brand", pingrove: "competitor" };
  const CONTEXT_TERMS = ["uptime", "monitor", "status", "page", "api", "alert", "webhook", "incident", "outage", "latency"];
  const POS = ["love", "great", "solid", "nice", "fast", "thanks", "saved", "best"];
  const NEG = ["down", "late", "broken", "slow"];
  const NEG_ES = ["tarde", "falla"]; // Spanish, not native-checked
  const BUY = ["alternative", "switch", "pricing", "pay", "plan"];
  const BUG = ["error", "repro", "stack"];
  const SARCASM = [/thanks a lot/i, /\/s\b/];

  // Invented posts. Source names are labels only; every account and post is made up.
  const POSTS = [
    { id: "P01", src: "X", who: "@fictional_oncall_dev", tag: "plain", text: "Driftwood paged us 40 seconds after the API went down last night. Solid uptime monitor, love the status page.", gold: { kept: true, sent: "positive", intents: ["praise"] } },
    { id: "P02", src: "Bluesky", who: "@madeup-beachcomber", tag: "common word", text: "Collected driftwood on the beach this morning, building a little shelf with it.", gold: { kept: false } },
    { id: "P03", src: "Google reviews", who: "Invented Reviewer 7", tag: "common word", text: "Driftwood Grill downtown has the best fish tacos, great service.", gold: { kept: false } },
    { id: "P04", src: "Reddit", who: "u/not_a_real_sre", tag: "sarcasm", text: "Thanks a lot Driftwood, the alerts arrived great and early, a full hour after the site was down and the status page still said green. /s", gold: { kept: true, sent: "negative", intents: ["complaint"] } },
    { id: "P05", src: "Hacker News", who: "fakehn_user42", tag: "competitor ask", text: "Pingrove has been great for us, honestly solid, but the pricing jumped. Any alternative uptime monitor with status pages and webhook alerts on a cheap team plan?", gold: { kept: true, sent: "positive", intents: ["buy_intent", "question"] } },
    { id: "P06", src: "Google Play", who: "Usuario Inventado", tag: "mixed language", text: "Driftwood uptime app is fast pero las alertas del status page llegan tarde, siempre tarde, y el monitor falla.", gold: { kept: true, sent: "negative", intents: ["complaint"] } },
    { id: "P07", src: "GitHub", who: "example-org/infra (invented)", tag: "bug + lead", text: "Webhook alerts from the Driftwood uptime monitor fire twice after a 502 error. Repro steps below. If this is fixed we would pay for the team plan for 30 seats.", gold: { kept: true, sent: "neutral", intents: ["bug_report", "buy_intent"] } },
    { id: "P08", src: "DEV", who: "imaginary_backend_dev", tag: "plain", text: "How do I add a second status page in Driftwood for our staging API?", gold: { kept: true, sent: "neutral", intents: ["question"] } },
    { id: "P09", src: "Reddit", who: "u/pretend_cto_9", tag: "plain lead", text: "Looking to switch our 12 services to Driftwood, does the uptime monitor have a yearly plan?", gold: { kept: true, sent: "neutral", intents: ["buy_intent", "question"] } },
    { id: "P10", src: "Bluesky", who: "@nobody-real-ops", tag: "competitor plain", text: "Pingrove status pages look great on mobile, nice uptime monitor.", gold: { kept: true, sent: "positive", intents: ["praise"] } },
    { id: "P11", src: "Mastodon", who: "@sample_admin@fake.example", tag: "plain", text: "Thanks Driftwood, the status page and uptime alerts saved our launch.", gold: { kept: true, sent: "positive", intents: ["praise"] } },
    { id: "P12", src: "Stack Overflow", who: "invented_asker_301", tag: "plain", text: "Driftwood API check returns latency in ms; how do I set an alert when it crosses 800?", gold: { kept: true, sent: "neutral", intents: ["question"] } },
  ];

  const OPTIONS = {
    sense: [["keyword", "Keep any keyword match"], ["context", "Score match against the company context"]],
    sarcasm: [["literal", "Read words literally"], ["cues", "Flip positive words when a sarcasm cue is present"]],
    competitor: [["praise_only", "Competitor posts: sentiment only"], ["ask_signal", "Competitor posts: look for switching asks"]],
    lang: [["english_only", "Use the English lexicon only"], ["full", "Use English and Spanish lexicons"]],
    bug: [["bug_only", "Bug report: label bug only"], ["multi", "Bug report plus any other intent"]],
    threshold: [["60", "Keep at relevance 60 or more"], ["75", "Keep at relevance 75 or more"]],
  };
  const LABEL = { sense: "Keyword sense", sarcasm: "Sarcasm", competitor: "Competitor mentions", lang: "Mixed language", bug: "Bug reports", threshold: "Alert threshold" };
  const BUILDS = {
    "Scorer Build 1": { sense: "keyword", sarcasm: "literal", competitor: "praise_only", lang: "english_only", bug: "bug_only", threshold: "60" },
    "Scorer Build 2": { sense: "context", sarcasm: "cues", competitor: "ask_signal", lang: "english_only", bug: "bug_only", threshold: "75" },
  };
  const custom = Object.assign({}, BUILDS["Scorer Build 2"]); // Custom starts from Build 2

  // The scorer.
  const tokens = (t) => t.toLowerCase().split(/[^a-z0-9áéíóúñ]+/).filter(Boolean);
  const has = (toks, list) => list.filter((w) => toks.some((t) => t.startsWith(w)));
  function score(post, cfg) {
    const toks = tokens(post.text);
    const matched = Object.keys(KEYWORDS).filter((k) => toks.includes(k));
    const hits = has(toks, CONTEXT_TERMS);
    const relevance = !matched.length ? 0 : cfg.sense === "keyword" ? 80 : Math.min(100, 30 + 15 * hits.length);
    const kept = relevance >= Number(cfg.threshold);
    const sarcastic = cfg.sarcasm === "cues" && SARCASM.some((r) => r.test(post.text));
    const posN = toks.filter((t) => POS.includes(t)).length;
    const negN = toks.filter((t) => NEG.includes(t) || (cfg.lang === "full" && NEG_ES.includes(t))).length;
    const net = sarcastic ? -(posN + negN) : posN - negN;
    const sent = net > 0 ? "positive" : net < 0 ? "negative" : "neutral";
    const competitorOnly = matched.length > 0 && matched.every((k) => KEYWORDS[k] === "competitor");
    const bug = has(toks, BUG).length > 0;
    let intents = [];
    if (bug) intents.push("bug_report");
    if (has(toks, BUY).length && !(competitorOnly && cfg.competitor === "praise_only")) intents.push("buy_intent");
    if (post.text.includes("?")) intents.push("question");
    if (sent === "negative") intents.push("complaint");
    if (bug && cfg.bug === "bug_only") intents = ["bug_report"];
    if (!intents.length && sent === "positive") intents.push("praise");
    return { relevance, kept, sent, intents, hits, matched };
  }

  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function judge(post, out) {
    const g = post.gold, why = [];
    if (out.kept !== g.kept) why.push(g.kept ? "dropped a post that should alert" : "alerted on a post about something else");
    if (g.kept && out.kept) {
      if (out.sent !== g.sent) why.push(`sentiment ${out.sent}, hand label ${g.sent}`);
      if (!sameSet(out.intents, g.intents)) why.push(`intents [${out.intents.join(", ") || "none"}], hand label [${g.intents.join(", ")}]`);
    }
    const lead = g.kept && g.intents.includes("buy_intent");
    return {
      ok: !why.length, why,
      falseAlert: out.kept && !g.kept,
      missedLead: lead && !(out.kept && out.intents.includes("buy_intent")),
      flip: g.kept && out.kept && ((g.sent === "positive" && out.sent === "negative") || (g.sent === "negative" && out.sent === "positive")),
    };
  }
  function runAll(cfg, base) {
    const res = POSTS.map((p) => { const out = score(p, cfg), j = judge(p, out); let changed = false;
      if (base) { const b = score(p, base); changed = b.kept !== out.kept || b.sent !== out.sent || !sameSet(b.intents, out.intents); }
      return { p, out, j, changed }; });
    const n = (f) => res.filter(f).length;
    return { res, falseAlerts: n((r) => r.j.falseAlert), missedLeads: n((r) => r.j.missedLead), flips: n((r) => r.j.flip), passed: n((r) => r.j.ok), changed: n((r) => r.changed), fixed: base ? n((r) => r.changed && r.j.ok) : 0 };
  }

  // Rendering.
  let ver = "Scorer Build 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  const pill = (t, cls) => `<span class="pill ${cls}">${esc(t)}</span>`;
  function chart(R, th) {
    const w = 34, h = 120, W = 10 + R.res.length * w;
    const bars = R.res.map((r, i) => { const x = 8 + i * w, hh = r.out.relevance, y = 100 - hh;
      const col = r.j.ok ? "var(--good)" : "var(--bad)";
      return `<rect x="${x}" y="${y}" width="24" height="${hh}" fill="${col}"/><text x="${x + 12}" y="${h - 6}" font-size="9" text-anchor="middle" fill="#5d6170">${r.p.id}</text>`; }).join("");
    const ty = 100 - th;
    return `<svg viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="Relevance per post with alert threshold">${bars}<line x1="0" x2="${W}" y1="${ty}" y2="${ty}" stroke="#15171d" stroke-dasharray="4 3"/><text x="${W - 4}" y="${ty - 3}" font-size="9" text-anchor="end" fill="#15171d">threshold ${th}</text></svg><div class="note small">Relevance 0 to 100 per post. Green: matches the hand labels. Red: does not.</div>`;
  }
  function render() {
    $("mzv-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("mzv-custom").style.display = ver === "Custom" ? "" : "none";
    const isBase = ver === "Scorer Build 1", cfg = cfgOf(ver), R = runAll(cfg, isBase ? null : BUILDS["Scorer Build 1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("mzv-stats").innerHTML = stat(R.falseAlerts, R.falseAlerts === 1 ? "false alert" : "false alerts", R.falseAlerts) + stat(R.missedLeads, R.missedLeads === 1 ? "missed lead" : "missed leads", R.missedLeads)
      + stat(R.flips, R.flips === 1 ? "sentiment flip" : "sentiment flips", R.flips) + stat(`${R.passed} of ${POSTS.length}`, "posts match the hand labels", R.passed < POSTS.length);
    $("mzv-reg").textContent = isBase ? "Scorer Build 1 is the baseline for change counts." : `Against Scorer Build 1: ${R.changed} ${R.changed === 1 ? "post" : "posts"} scored differently, ${R.fixed} of them now matching the hand labels.`;
    $("mzv-chart").innerHTML = chart(R, Number(cfg.threshold));
    $("mzv-posts").innerHTML = R.res.filter((r) => !onlyBad || !r.j.ok).map((r) => {
      const g = r.p.gold, o = r.out;
      const goldTxt = g.kept ? `kept · ${g.sent} · ${g.intents.join(", ")}` : "dropped";
      const outTxt = `relevance ${o.relevance} · ${o.kept ? "kept" : "dropped"}${o.kept ? ` · ${o.sent} · ${o.intents.join(", ") || "none"}` : ""}`;
      return `<div class="card case" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><div><span class="mono small">${r.p.id}</span> ${pill(r.p.src, "info")} ${pill(r.p.tag, "warn")} ${r.changed ? pill("changed", "info") : ""}</div>${r.j.ok ? pill("match", "good") : pill("mismatch", "bad")}</div>
        <p style="margin:8px 0">${esc(r.p.text)}</p><div class="small note">${esc(r.p.who)} (invented account)</div>
        <div class="grid2 small" style="margin-top:8px"><div><div class="label">Hand label</div>${esc(goldTxt)}</div><div><div class="label">This build</div>${esc(outTxt)}<div class="note small">context terms: ${esc(o.hits.join(", ") || "none")}</div></div></div>
        ${r.j.ok ? "" : `<ul class="small" style="margin:6px 0 0;padding-left:18px">${r.j.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`}</div>`;
    }).join("") || '<p class="note">Every post matches the hand labels for this build.</p>';
  }
  function renderStatic() {
    $("mzv-custom").innerHTML = `<div class="label">Build your own scorer behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mzv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mzv-context").innerHTML = `<div class="label">Company context every build scores against</div><p class="small" style="margin:4px 0">${esc(CONTEXT)}</p><div class="small">Keywords: ${Object.entries(KEYWORDS).map(([k, v]) => `<span class="mono">${k}</span> (${v})`).join(", ")}</div><p class="note small" style="margin:8px 0 0">Invented company, competitor and posts.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("mzv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mzv-filter").onchange = () => { onlyBad = $("mzv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("mzv-c-" + k).onchange = () => { custom[k] = $("mzv-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { POSTS, BUILDS, score, runAll };
})();
