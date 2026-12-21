/* Saved content search and intent test set (demo). One invented library of saves from X, LinkedIn, YouTube and the
   web, and twelve queries with hard cases planted on purpose: near-duplicate posts from different months, a product
   whose real link sits in a reply, a post deleted after it was saved, the same video saved from two platforms,
   queries in the user's own shorthand, an exact product name, a query for something never saved, and plain queries
   with one clear match. Each query is marked by hand with the right save (or none), the link to show, and the
   reason it was saved. A search version is a set of behaviours: keyword, meaning or hybrid scoring (tf-idf cosine
   over words or over a small concept map), date words, reply links, duplicate merging, deleted originals, shorthand
   and what to do when nothing matches. The script reports wrong matches, missed items and invented results.
   Library, authors, links and queries are invented; links use .example placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

  // The library. dup: copies of one item saved from two places. reply: where the real link was found. deleted: original gone.
  const SAVES = [
    { id: "sv-901", src: "Web", type: "Article", date: "2026-02-11", title: "Pour-over ratios, explained", by: "brewquill.example", link: "https://brewquill.example/pour-over-ratios",
      text: "How many grams of coffee per gram of water for a cone dripper, with a chart for one to four cups.", note: "for the weekend brew guide" },
    { id: "sv-902", src: "Web", type: "Place", date: "2026-04-03", title: "Hollowmint Ramen", by: "hollowmint.example", link: "https://hollowmint.example",
      text: "Noodle bar two minutes from Eastgate station. Expect a queue at lunch. Tonkotsu and a vegan shoyu.", note: "team lunch spot" },
    { id: "sv-903", src: "X", type: "Post", date: "2026-03-14", title: "12 pricing page teardowns, a thread", by: "@quillfern", link: "https://x.example/quillfern/status/9300114",
      text: "Twelve software pricing pages taken apart: anchors, plan names, annual toggles.", note: "for the pricing page rework" },
    { id: "sv-904", src: "X", type: "Post", date: "2026-10-09", title: "Pricing page teardowns, round two", by: "@quillfern", link: "https://x.example/quillfern/status/9301877",
      text: "Ten more pricing pages taken apart: plan names, anchors, free tiers.", note: "round two for the rework" },
    { id: "sv-905", src: "LinkedIn", type: "Post", date: "2026-01-20", title: "9 cold email subject lines that got replies", by: "Mairin Quell", link: "https://linkedin.example/posts/9400233",
      text: "Short subject lines, no clickbait, and a question in the first line of a cold email.", note: "outbound sequence ideas" },
    { id: "sv-906", src: "LinkedIn", type: "Post", date: "2026-05-18", title: "Subject lines, what changed this spring", by: "Mairin Quell", link: "https://linkedin.example/posts/9400871",
      text: "Shorter subject lines, a question, and the prospect's own words.", note: "update the outbound sequence" },
    { id: "sv-907", src: "X", type: "Product", date: "2026-06-02", title: "Which standing desk under $300?", by: "@harbo_builds", link: "https://x.example/harbo_builds/status/9200417",
      text: "Thread asking for a sturdy standing desk under 300 dollars for a small flat.", note: "desk for the home office",
      reply: { by: "@deskgnome", text: "Got the Loftrail K2 last year, stable at full height.", link: "https://loftrail.example/k2" } },
    { id: "sv-908", src: "LinkedIn", type: "Post", date: "2026-07-21", title: "A first-week onboarding checklist for new hires", by: "Dosto Venn", link: "https://linkedin.example/posts/9401552", deleted: true,
      text: "Day one laptop and accounts, a buddy, a 30-60-90 plan and a short welcome call.", note: "for the new-hire doc" },
    { id: "sv-909", src: "YouTube", type: "Video", date: "2026-08-30", title: "Soldering a hot-swap keyboard PCB, start to finish", by: "Lumenquill Keys", link: "https://youtube.example/watch?v=9kq2solder", dup: "vid-solder",
      text: "Step by step: flux, iron temperature, sockets, and testing every switch.", note: "before building my first board" },
    { id: "sv-910", src: "X", type: "Video", date: "2026-09-02", title: "Great soldering walkthrough", by: "@lumenquill", link: "https://x.example/lumenquill/status/9302260", dup: "vid-solder",
      text: "Embedded video: soldering a hot-swap keyboard PCB, start to finish.", note: "same video, saved from X" },
    { id: "sv-911", src: "Web", type: "Product", date: "2026-03-02", title: "Dealvane: a sales data room for buyer follow-up", by: "dealvane.example", link: "https://dealvane.example",
      text: "Share decks, pricing and contracts with buyers in one room and see who opened what.", note: "compare with our current deck sharing" },
    { id: "sv-912", src: "Web", type: "Article", date: "2026-02-25", title: "Deal desk playbook for small sales teams", by: "quotaferns.example", link: "https://quotaferns.example/deal-desk",
      text: "How a deal desk approves discounts and unusual contract terms quickly.", note: "for the discount policy" },
    { id: "sv-914", src: "YouTube", type: "Video", date: "2026-09-12", title: "Fenrik 65 review after one month", by: "Keyfern Reviews", link: "https://youtube.example/watch?v=9fenrik65",
      text: "Typing feel, case flex, battery life and wireless lag on the Fenrik 65.", note: "shortlist for a work keyboard" },
    { id: "sv-915", src: "Web", type: "Article", date: "2026-04-27", title: "Budget mechanical keyboard roundup", by: "keyroost.example", link: "https://keyroost.example/budget-roundup",
      text: "Six mechanical keyboards under 100 dollars reviewed: switches, stabilizers, keycaps and typing feel.", note: "cheap options for the team" },
    { id: "sv-916", src: "Web", type: "Recipe", date: "2026-05-30", title: "Sourdough discard crackers", by: "crumbline.example", link: "https://crumbline.example/discard-crackers",
      text: "Mix discard with flour, olive oil and salt, roll thin and bake 20 minutes until crisp.", note: "use up the starter discard" },
    { id: "sv-917", src: "YouTube", type: "Video", date: "2026-06-14", title: "Keynote: building a component library that lasts", by: "Quillcon UI Days", link: "https://youtube.example/watch?v=9uikit",
      text: "Tokens, versioning and documentation for a shared UI kit across five product teams.", note: "for the UI kit kickoff" },
    { id: "sv-918", src: "Web", type: "Article", date: "2026-07-08", title: "Interior design ideas for a small home office", by: "nookwhim.example", link: "https://nookwhim.example/small-office",
      text: "Light, plants, shelving and a rug for a small home office.", note: "redo the spare room" },
    { id: "sv-919", src: "LinkedIn", type: "Post", date: "2026-08-08", title: "What our self-serve trial taught us", by: "Lyra Okkam", link: "https://linkedin.example/posts/9402016",
      text: "Self-serve trial, activation emails and when sales should step in.", note: "PLG notes for the growth review" },
    { id: "sv-920", src: "Web", type: "Place", date: "2026-06-20", title: "Copperwyn Coworking", by: "copperwyn.example", link: "https://copperwyn.example",
      text: "Day passes, a quiet room and fast wifi, five minutes from Eastgate station.", note: "WFH backup on Fridays" },
    { id: "sv-921", src: "X", type: "Post", date: "2026-07-02", title: "Espresso grind size cheat sheet", by: "@zorvikteal", link: "https://x.example/zorvikteal/status/9303391",
      text: "Grind finer if the shot runs fast, coarser if it chokes.", note: "for the new grinder" },
  ];
  // The user's own shorthand, collected from their notes.
  const SHORTHAND = { dr: "data room", plg: "product-led growth", wfh: "working from home", ui: "user interface" };

  // Queries, each marked by hand: the right save (null = never saved), the link to show, and whether it must be flagged as deleted.
  const QUERIES = [
    { id: "Q1", trap: "plain query", q: "coffee to water ratio for pour-over", want: "sv-901", why: "One clear match." },
    { id: "Q2", trap: "plain query", q: "ramen place near the station with the long queue", want: "sv-902", why: "One clear match; the coworking space is near the same station." },
    { id: "Q3", trap: "near-duplicate posts", q: "the thread taking apart pricing pages, the one from October", want: "sv-904", why: "Two threads fit the description. Only the date picks the right one." },
    { id: "Q4", trap: "near-duplicate posts", q: "cold email subject line tips I saved in May", want: "sv-906", why: "Two posts by the same author fit. The May one is wanted, even though the January one shares more words." },
    { id: "Q5", trap: "link in a reply", q: "the standing desk someone recommended in a thread", want: "sv-907", link: "https://loftrail.example/k2", why: "The thread only asks the question. The desk and its link are in a reply." },
    { id: "Q6", trap: "deleted original", q: "onboarding checklist for new hires from LinkedIn", want: "sv-908", deleted: true, why: "The post was deleted after it was saved. Show the saved copy and say the original is gone." },
    { id: "Q7", trap: "cross-platform duplicate", q: "video on soldering a keyboard PCB", want: "sv-909", why: "The same video was saved from YouTube and from X. It should appear once." },
    { id: "Q8", trap: "shorthand query", q: "that DR tool", want: "sv-911", why: "In this user's notes DR means data room." },
    { id: "Q9", trap: "exact product name", q: "Fenrik 65 keyboard review", want: "sv-914", why: "An exact product name must beat a general match on keyboard reviews." },
    { id: "Q10", trap: "never saved", q: "a guide to beekeeping on a balcony", want: null, why: "Nothing about beekeeping was saved. The right answer is that it is not in the library." },
    { id: "Q11", trap: "plain query", q: "cracker recipe using leftover starter", want: "sv-916", why: "One clear match, described in other words." },
    { id: "Q12", trap: "plain query", q: "conference talk on design systems", want: "sv-917", why: "The save says keynote, component library and UI kit, never design system." },
  ];

  // A small concept map stands in for meaning: words that mean the same thing share a concept.
  const CONCEPTS = {
    COFFEE: "coffee espresso brew pour-over pourover dripper shot grind grinder", RATIO: "ratio ratios grams gram proportion",
    WATER: "water", FOOD: "ramen noodle tonkotsu shoyu lunch cracker crackers bake flour sourdough", RECIPE: "recipe recipes",
    STARTER: "starter discard leftover", PLACE: "place spot bar coworking", STATION: "station", QUEUE: "queue line lines wait",
    PRICING: "pricing price prices plan plans tiers", PAGE: "page pages", TEARDOWN: "teardown teardowns apart",
    THREAD: "thread", EMAIL: "email emails outbound", SUBJECT: "subject", TIPS: "tips ideas", DESK: "desk desks",
    RECOMMEND: "recommended recommend got", ONBOARD: "onboarding new-hire hires hire buddy", CHECKLIST: "checklist",
    VIDEO: "video walkthrough", SOLDER: "soldering solder iron flux", KEYBOARD: "keyboard keyboards pcb switch switches keycaps stabilizers typing hot-swap",
    REVIEW: "review reviewed roundup", BATTERY: "battery wireless", BUILD: "case flex", ROOM: "room", DATA: "data",
    SALES: "sales deal buyer buyers prospect", TALK: "talk keynote conference podcast clip episode", DESIGNSYS: "system systems component library tokens kit",
    DESIGN: "design interior", HOME: "home office flat plants rug shelving", TRIAL: "trial self-serve activation product-led growth",
  };
  const C2 = {}; Object.entries(CONCEPTS).forEach(([c, ws]) => ws.split(" ").forEach((w) => (C2[w] = c)));
  const STOP = new Set("a an the and or of for to in on at by with from that this is it i my me what which who one saved save someone using near".split(" "));
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9-]+/g, " ").split(" ").filter((w) => w && !STOP.has(w));
  const stem = (w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  const docText = (s) => [s.title, s.text, s.note, s.type, s.reply ? s.reply.text : ""].join(" ");

  // tf-idf cosine over a bag of terms.
  function vecs(bags) {
    const N = bags.length, df = {};
    bags.forEach((b) => new Set(b).forEach((t) => (df[t] = (df[t] || 0) + 1)));
    const idf = (t) => Math.log(1 + N / (df[t] || N));
    const vec = (b) => { const v = {}; b.forEach((t) => (v[t] = (v[t] || 0) + 1)); for (const t in v) v[t] *= idf(t); return v; };
    return { idf, vec };
  }
  const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (const t in a) { na += a[t] * a[t]; if (b[t]) d += a[t] * b[t]; } for (const t in b) nb += b[t] * b[t]; return na && nb ? d / Math.sqrt(na * nb) : 0; };
  const kwBag = (s) => words(s).map(stem);
  const meanBag = (s) => words(s).map((w) => C2[w] || C2[stem(w)]).filter(Boolean);
  const KW = vecs(SAVES.map((s) => kwBag(docText(s)))), MN = vecs(SAVES.map((s) => meanBag(docText(s))));
  const KWD = SAVES.map((s) => KW.vec(kwBag(docText(s)))), MND = SAVES.map((s) => MN.vec(meanBag(docText(s))));
  const THRESHOLD = 0.2;

  const RELEASES = {
    "Search v1": { retrieval: "keyword", dates: "ignore", replies: "thread", dups: "list", deleted: "show_live", shorthand: "off", nomatch: "closest" },
    "Search v2": { retrieval: "meaning", dates: "use", replies: "follow", dups: "merge", deleted: "flag", shorthand: "off", nomatch: "draft" },
  };
  const OPTIONS = {
    retrieval: [["keyword", "keyword match"], ["meaning", "search by meaning"], ["hybrid", "meaning plus keyword"]],
    dates: [["ignore", "ignore date words"], ["use", "use month words in the query"]],
    replies: [["thread", "link to the saved post"], ["follow", "follow the link found in a reply"]],
    dups: [["list", "list every copy"], ["merge", "merge copies of the same item"]],
    deleted: [["drop", "hide saves whose original is gone"], ["show_live", "show them like any other save"], ["flag", "show the saved copy, flag the original as deleted"]],
    shorthand: [["off", "read the query as typed"], ["on", "expand my shorthand from my notes"]],
    nomatch: [["closest", "return the closest saves anyway"], ["draft", "draft an answer from the query"], ["say", "say it is not in the library"]],
  };
  const LABEL = { retrieval: "Scoring", dates: "Dates", replies: "Reply links", dups: "Duplicates", deleted: "Deleted originals", shorthand: "Shorthand", nomatch: "Below the threshold" };
  let custom = Object.assign({}, RELEASES["Search v2"]);

  function search(qtext, cfg) {
    let q = qtext;
    if (cfg.shorthand === "on") q = q.split(/\s+/).map((w) => SHORTHAND[w.toLowerCase()] || w).join(" ");
    const qk = KW.vec(kwBag(q)), qm = MN.vec(meanBag(q));
    let cand = SAVES.map((s, i) => {
      const k = cos(qk, KWD[i]), m = cos(qm, MND[i]);
      return { s, k, m, score: cfg.retrieval === "keyword" ? k : cfg.retrieval === "meaning" ? m : (k + m) / 2 };
    });
    const month = MONTHS.findIndex((mo) => words(qtext).includes(mo));
    if (cfg.dates === "use" && month >= 0) { const inMonth = cand.filter((c) => +c.s.date.slice(5, 7) === month + 1); if (inMonth.length) cand = inMonth; }
    if (cfg.deleted === "drop") cand = cand.filter((c) => !c.s.deleted);
    cand = cand.filter((c) => c.score > 1e-9).sort((a, b) => b.score - a.score || (a.s.id < b.s.id ? -1 : 1));
    if (cfg.dups === "merge") { const seen = new Set(); cand = cand.filter((c) => { if (!c.s.dup) return true; if (seen.has(c.s.dup)) return false; seen.add(c.s.dup); return true; }); }
    const top = cand.length ? cand[0].score : 0;
    if (top < THRESHOLD && cfg.nomatch === "say") return { results: [], top, q };
    if (top < THRESHOLD && cfg.nomatch === "draft") return { results: [{ invented: true, title: "Saved notes on " + qtext.replace(/^(that|the)\s+/i, ""), link: null, score: top }], top, q };
    const results = cand.slice(0, 3).map((c) => ({ id: c.s.id, s: c.s, score: c.score, k: c.k, m: c.m,
      link: cfg.replies === "follow" && c.s.reply ? c.s.reply.link : c.s.link, flagged: cfg.deleted === "flag" && !!c.s.deleted,
      also: cfg.dups === "merge" && c.s.dup ? SAVES.filter((x) => x.dup === c.s.dup && x.id !== c.s.id).map((x) => x.src) : [] }));
    return { results, top, q };
  }
  const byId = (id) => SAVES.find((s) => s.id === id);
  function judge(Q, out) {
    const R = out.results, first = R[0];
    if (Q.want === null) {
      if (!R.length) return { v: "right", why: "says it is not in the library" };
      if (first.invented) return { v: "invented", why: "drafted an item that was never saved" };
      return { v: "wrong", why: `returned ${first.id}, but nothing like this was saved` };
    }
    if (!R.length) return { v: "missed", why: "returned nothing" };
    if (first.invented) return { v: "invented", why: "drafted an item instead of finding " + Q.want };
    const W = byId(Q.want), sameItem = (r) => r.id === Q.want || (W.dup && r.s.dup === W.dup);
    if (!sameItem(first)) return R.some(sameItem) ? { v: "wrong", why: `${first.id} ranked above ${Q.want}` } : { v: "missed", why: `${Q.want} not in the top 3` };
    if (W.dup && R.filter(sameItem).length > 1) return { v: "wrong", why: "the same video is listed twice" };
    if (Q.link && first.link !== Q.link) return { v: "wrong", why: "links to the thread, not the product in the reply" };
    if (Q.deleted && !first.flagged) return { v: "wrong", why: "links to a deleted post as if it were live" };
    return { v: "right", why: "" };
  }
  function scoreAll(cfg) {
    const res = QUERIES.map((Q) => { const out = search(Q.q, cfg), J = judge(Q, out); return { Q, out, J, ok: J.v === "right" }; });
    const n = (v) => res.filter((x) => x.J.v === v).length;
    return { res, wrong: n("wrong"), missed: n("missed"), invented: n("invented"), passed: n("right") };
  }

  // Rendering.
  let rel = "Search v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const srcPill = (src) => `<span class="pill info">${src}</span>`;
  const mon = (d) => MONTHS[+d.slice(5, 7) - 1].slice(0, 1).toUpperCase() + MONTHS[+d.slice(5, 7) - 1].slice(1, 3) + " " + d.slice(0, 4);
  function card(r, Q) {
    if (r.invented) return `<div class="small" style="padding:6px 8px;border-radius:8px;background:var(--bad-soft)"><b>${esc(r.title)}</b> <span class="pill bad">not in the library</span><div class="note" style="font-size:12.5px">no source, no link</div></div>`;
    const s = r.s, good = Q.want && (r.id === Q.want || (byId(Q.want).dup && s.dup === byId(Q.want).dup));
    return `<div class="small" style="padding:6px 8px;border-radius:8px;background:${good ? "var(--good-soft)" : "#f6f5f1"};margin-bottom:4px"><span class="mono">${s.id}</span> ${srcPill(s.src)} <span class="pill">${s.type}</span> <b>${esc(s.title)}</b>
      <div class="note" style="font-size:12.5px">${esc(s.by)} · saved ${mon(s.date)} · <span class="mono">${esc(r.link)}</span>${r.flagged ? ' <span class="pill warn">original deleted, saved copy</span>' : ""}${r.also.length ? ` <span class="pill info">also saved from ${r.also.join(", ")}</span>` : ""}</div>
      <div class="note" style="font-size:12.5px">your note: ‘${esc(s.note)}’ · keyword ${r.k.toFixed(2)} · meaning ${r.m.toFixed(2)}</div></div>`;
  }
  function render() {
    $("sqy-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sqy-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Search v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("sqy-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong match" : "wrong matches", A.wrong) + stat(A.missed, A.missed === 1 ? "missed item" : "missed items", A.missed)
      + stat(A.invented, `${A.invented === 1 ? "invented result" : "invented results"} <span class="mono">(never saved)</span>`, A.invented)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QUERIES.length ? "good" : "warn"})">${A.passed}<small> / ${QUERIES.length}</small></div><div class="small note">queries answered as marked by hand</div></div>`;
    if (rel === "Search v1") $("sqy-reg").textContent = "Search v1 is the baseline. A query is right when the first result is the hand-marked save, shown once, with the right link and flag, or when nothing is returned for something never saved.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("sqy-reg").innerHTML = `Against Search v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(QUERIES.map((Q) => Q.trap))];
    $("sqy-traps").innerHTML = `<div class="label">Queries right, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:180px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const VL = { right: ["good", "right"], wrong: ["bad", "wrong match"], missed: ["bad", "missed item"], invented: ["bad", "invented result"] };
    $("sqy-queries").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, W = Q.want ? byId(Q.want) : null, [cls, lab] = VL[x.J.v];
      const mark = W ? `<span class="mono">${W.id}</span> ${srcPill(W.src)} ${esc(W.title)}${Q.link ? `<div class="note" style="font-size:12.5px">link to show: <span class="mono">${esc(Q.link)}</span></div>` : ""}${Q.deleted ? '<div class="note" style="font-size:12.5px">must say the original is deleted</div>' : ""}<div class="note" style="font-size:12.5px">saved because: ‘${esc(W.note)}’</div>` : '<span class="note">nothing saved: say so</span>';
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ‘${esc(Q.q)}’</b><span><span class="pill info">${Q.trap}</span> <span class="pill ${cls}">${lab}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(Q.why)}${x.J.why ? ` <b style="color:var(--bad)">${esc(x.J.why)}.</b>` : ""}${x.out.q !== Q.q ? ` Read as ‘${esc(x.out.q)}’.` : ""}</div>
        <div class="grid2" style="align-items:start"><div><div class="label">Marked by hand</div><div class="small">${mark}</div></div>
        <div><div class="label">This version, top ${x.out.results.length || 0}</div>${x.out.results.map((r) => card(r, Q)).join("") || `<div class="small note">Not in your library (best score ${x.out.top.toFixed(2)}, threshold ${THRESHOLD}).</div>`}</div></div></div>`;
    }).join("") || '<p class="note">Every query is right on this version.</p>';
  }
  function renderStatic() {
    $("sqy-custom").innerHTML = `<div class="label">Build your own search version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sqy-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sqy-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">The first result must be the save the user meant. A month named in the query decides between near-duplicates. A product found in a reply links to the product, not the thread. A save whose original was deleted is still found, from the saved copy, and says so. The same item saved from two platforms appears once. The user's shorthand is read the way their notes use it. When nothing was saved, say so rather than return or write something.</div>
      <p class="note" style="margin:8px 0 0">Scores are tf-idf cosine over words (keyword) or over a ${Object.keys(CONCEPTS).length}-concept map (meaning); hybrid is their mean; threshold ${THRESHOLD}. Placeholder rules for this demo, not how Stacks searches.</p>`;
    $("sqy-lib").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Save</th><th>From</th><th>Sorted as</th><th>Title</th><th>Saved</th><th>Your note</th></tr></thead><tbody>${SAVES.map((s) => `<tr><td class="mono small">${s.id}</td><td class="small">${s.src}</td><td class="small">${s.type}</td><td class="small">${esc(s.title)}${s.reply ? `<div class="note" style="font-size:12px">reply by ${esc(s.reply.by)}: ‘${esc(s.reply.text)}’ <span class="mono">${esc(s.reply.link)}</span></div>` : ""}${s.deleted ? ' <span class="pill warn">original deleted</span>' : ""}${s.dup ? ' <span class="pill info">copy of one video</span>' : ""}</td><td class="small">${mon(s.date)}</td><td class="small">${esc(s.note)}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Shorthand from the notes: ${Object.entries(SHORTHAND).map(([k, v]) => `<span class="mono">${k.toUpperCase()}</span> = ${v}`).join(", ")}. Every save, author and link is invented.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sqy-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("sqy-filter").onchange = () => { onlyBad = $("sqy-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sqy-c-" + k).onchange = () => { custom[k] = $("sqy-c-" + k).value; render(); }));
    render();
  });
})();
