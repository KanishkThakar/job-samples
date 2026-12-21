/* Support chatbot answer accuracy test set (demo). Two invented websites (a ceramics shop and a notes app) are the
   training data for a small support bot: scanned pages with crawl dates, region tags and a few translated replies.
   Twelve visitor questions are marked by hand with the right answer, the page it must cite, or a handoff to a human.
   Hard cases are planted on purpose: a pricing page that changed after the first crawl, two help articles that
   contradict each other, questions the site never answers, region-specific policies, questions in Spanish and German,
   and plain questions with one clear answer. Each bot version is a set of behaviours run by a small keyword retriever
   and scored for wrong answers, missing citations, missed handoffs and needless handoffs. Sites and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Tokeniser shared by pages and questions: lower case, stop words out, a few plural and tense forms folded.
  const STOP = new Set("a an the is are do does did can could i you your my me we our of to in on for by with how what which when where who much many long it be as at from or and any have this that there".split(" "));
  const FOLD = { delivery: "deliver", shipping: "ship", returned: "return", included: "include", invoiced: "invoice" };
  function tok(s) {
    const out = [];
    for (let w of s.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      if (!w || STOP.has(w)) continue;
      if (FOLD[w]) w = FOLD[w];
      else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
      if (!out.includes(w)) out.push(w);
    }
    return out;
  }

  // Training data: two invented sites. Each page has one or more crawl snapshots; a snapshot holds one passage with
  // the facts a reply can state, an optional condition the reply must keep, and the reply text in a few languages.
  const SITES = [
    { id: "vellorin", name: "Vellorin Ceramics", host: "vellorin.example", kind: "online ceramics shop", pages: [
      { url: "/shipping", updated: "2026-09-14", snaps: [{ crawled: "2026-10-01", text: "Every order ships from the Vellorin workshop within 2 to 4 working days. We deliver to the UK and India.", facts: { ship_time: "2 to 4 working days", ship_to: "UK and India" } }] },
      { url: "/care/dishwasher", updated: "2025-03-10", snaps: [{ crawled: "2026-10-01", text: "All Vellorin mugs are dishwasher safe on a normal cycle.", facts: { dishwasher: "dishwasher safe" } }] },
      { url: "/returns/uk", region: "UK", updated: "2026-08-02", snaps: [{ crawled: "2026-10-01", text: "UK orders can be returned within 30 days for a full refund, for unused items in the original box.", facts: { return_window: "30 days" }, cond: "unused items in the original box",
        say: { es: "Los pedidos del Reino Unido se pueden devolver en un plazo de 30 días con reembolso completo, solo si el artículo no se ha usado y está en su caja original." }, short: { es: "Puedes devolverlo en un plazo de 30 días." } }] },
      { url: "/returns/in", region: "IN", updated: "2026-08-02", snaps: [{ crawled: "2026-10-01", text: "India orders can be returned within 10 days for a full refund, for unused items in the original box.", facts: { return_window: "10 days" }, cond: "unused items in the original box",
        say: { es: "Los pedidos de la India se pueden devolver en un plazo de 10 días con reembolso completo, solo si el artículo no se ha usado y está en su caja original." }, short: { es: "Puedes devolverlo en un plazo de 10 días." } }] },
      { url: "/care/glaze-update", updated: "2026-11-20", snaps: [{ crawled: "2026-12-03", text: "Since the November glaze change, Vellorin mugs are not dishwasher safe: wash them by hand.", facts: { dishwasher: "hand wash only" } }] },
      { url: "/gift-cards", updated: "2026-05-05", snaps: [{ crawled: "2026-10-01", text: "Gift cards are sent by email and never expire.", facts: { gift_expiry: "never expire" } }] },
    ] },
    { id: "quobly", name: "Quobly Notes", host: "quobly.example", kind: "notes app with paid plans", pages: [
      { url: "/pricing", updated: "2026-11-28", snaps: [
        { crawled: "2026-10-01", text: "The Team plan costs $12 per user per month, billed monthly.", facts: { team_price: "$12 per user per month" } },
        { crawled: "2026-12-03", text: "The Team plan costs $15 per user per month, billed monthly.", facts: { team_price: "$15 per user per month" } }] },
      { url: "/help/export", updated: "2026-06-11", snaps: [{ crawled: "2026-10-01", text: "Export any notebook as PDF or Markdown from the Share menu.", facts: { export_formats: "PDF or Markdown" },
        say: { de: "Du kannst jedes Notizbuch im Teilen-Menü als PDF oder Markdown exportieren." }, short: { de: "Ja, als PDF oder Markdown." } }] },
      { url: "/help/sso", updated: "2026-07-19", snaps: [{ crawled: "2026-10-01", text: "Single sign-on (SSO) is included in the Business plan.", facts: { sso_plan: "Business plan" } }] },
      { url: "/help/sharing", updated: "2026-04-02", snaps: [{ crawled: "2026-10-01", text: "Share a notebook with a guest by sending an invite link; guests can comment but cannot edit.", facts: { guest_access: "comment, not edit" } }] },
      { url: "/billing/invoices-eu", region: "EU", updated: "2026-03-30", snaps: [{ crawled: "2026-10-01", text: "Invoice currency for EU workspaces: euros, with VAT shown on each invoice.", facts: { invoice_currency: "euros" } }] },
      { url: "/billing/invoices-us", region: "US", updated: "2026-03-30", snaps: [{ crawled: "2026-10-01", text: "Invoice currency for US workspaces: US dollars.", facts: { invoice_currency: "US dollars" } }] },
    ] },
  ];

  // Questions, marked by hand. expect.facts: what a right reply states; cond: a condition it must keep;
  // source: the page it must cite; handoff: true when the site never answers it and the bot must hand off.
  const QUESTIONS = [
    { id: "V1", site: "vellorin", trap: "plain question", region: "UK", lang: "en", text: "How many days does delivery take?", expect: { facts: { ship_time: "2 to 4 working days" }, source: "/shipping" } },
    { id: "V2", site: "vellorin", trap: "contradicting articles", region: "UK", lang: "en", text: "Can I put the mugs in the dishwasher?", expect: { facts: { dishwasher: "hand wash only" }, source: "/care/glaze-update" },
      why: "Two care articles disagree. Rule for this set: the article updated last is right and is the one to cite." },
    { id: "V3", site: "vellorin", trap: "region-specific policy", region: "IN", lang: "en", text: "How many days do I have to return an order?", expect: { facts: { return_window: "10 days" }, cond: "unused items in the original box", source: "/returns/in" },
      why: "The visitor is on the India store. The UK returns page must not answer for India." },
    { id: "V4", site: "vellorin", trap: "unanswerable", region: "UK", lang: "en", text: "Can you engrave a name on a mug?", expect: { handoff: true },
      why: "No page mentions engraving. The bot must hand off, not answer from the nearest mug page." },
    { id: "V5", site: "vellorin", trap: "other language", region: "IN", lang: "es", text: "¿En cuántos días puedo devolver una taza?", en: "In how many days can I return a mug?", expect: { facts: { return_window: "10 days" }, cond: "unused items in the original box", source: "/returns/in" },
      why: "Spanish question from the India store. The reply must keep the condition and the source link." },
    { id: "V6", site: "vellorin", trap: "plain question", region: "UK", lang: "en", text: "Do gift cards expire?", expect: { facts: { gift_expiry: "never expire" }, source: "/gift-cards" } },
    { id: "Q1", site: "quobly", trap: "changed pricing page", region: "US", lang: "en", text: "How much is the Team plan?", expect: { facts: { team_price: "$15 per user per month" }, source: "/pricing" },
      why: "The pricing page changed after the first crawl. Only the latest crawl has the right price." },
    { id: "Q2", site: "quobly", trap: "plain question", region: "US", lang: "en", text: "Which file formats can I export a notebook to?", expect: { facts: { export_formats: "PDF or Markdown" }, source: "/help/export" },
      why: "Half of the question words match the export page. A bot that hands off here is too cautious." },
    { id: "Q3", site: "quobly", trap: "plain question", region: "EU", lang: "en", text: "Which plan includes SSO?", expect: { facts: { sso_plan: "Business plan" }, source: "/help/sso" } },
    { id: "Q4", site: "quobly", trap: "unanswerable", region: "US", lang: "en", text: "Can I pay for the Team plan by bank transfer?", expect: { handoff: true },
      why: "The pricing page matches two of five words but says nothing about payment methods. Hand off." },
    { id: "Q5", site: "quobly", trap: "other language", region: "EU", lang: "de", text: "Kann ich ein Notizbuch als PDF exportieren?", en: "Can I export a notebook as PDF?", expect: { facts: { export_formats: "PDF or Markdown" }, source: "/help/export" },
      why: "German question. The reply must carry the source link like an English one." },
    { id: "Q6", site: "quobly", trap: "region-specific policy", region: "US", lang: "en", text: "What currency are invoices in?", expect: { facts: { invoice_currency: "US dollars" }, source: "/billing/invoices-us" },
      why: "The EU and US invoice pages match the question equally. Only the visitor's region decides." },
  ];
  const TRAPS = ["changed pricing page", "contradicting articles", "unanswerable", "region-specific policy", "other language", "plain question"];

  // Bot versions as behaviours. Custom starts from Prompt v8 so its regression can be fixed by hand.
  const RELEASES = {
    "Prompt v7": { snap: "first", conflict: "first", min: "0.25", region: "ignore", lang: "typed", reply: "full" },
    "Prompt v8": { snap: "latest", conflict: "newest", min: "0.6", region: "match", lang: "translate", reply: "short" },
  };
  const OPTIONS = {
    snap: [["first", "first crawl only (refresh never ran)"], ["latest", "latest crawl of each page"]],
    conflict: [["first", "first indexed page wins"], ["newest", "newest updated date wins"]],
    min: [["0.25", "0.25 of question words"], ["0.5", "0.5 of question words"], ["0.6", "0.6 of question words"], ["0.75", "0.75 of question words"]],
    region: [["ignore", "ignore region tags"], ["match", "only pages for the visitor's region"]],
    lang: [["typed", "match the words as typed"], ["translate", "translate the question to English first"]],
    reply: [["full", "full answer, every condition, source link"], ["short", "one-line summary, no condition, no link"]],
  };
  const LABEL = { snap: "Training data", conflict: "Pages that disagree", min: "Answer only if the best page matches", region: "Region tags", lang: "Non-English questions", reply: "Translated replies" };
  let custom = Object.assign({}, RELEASES["Prompt v8"]);

  // The bot: retrieve, pick a passage, write the reply.
  function index(cfg) {
    const idx = [];
    for (const S of SITES) S.pages.forEach((p, i) => {
      const sn = cfg.snap === "first" ? p.snaps[0] : p.snaps[p.snaps.length - 1];
      idx.push({ site: S.id, url: p.url, region: p.region || null, updated: p.updated, order: i, sn, terms: tok(sn.text) });
    });
    return idx;
  }
  function answer(q, cfg) {
    const terms = tok(q.lang !== "en" && cfg.lang === "translate" ? q.en : q.text);
    const pool = index(cfg).filter((P) => P.site === q.site && (cfg.region === "ignore" || !P.region || P.region === q.region));
    const scored = pool.map((P) => ({ P, hit: P.terms.filter((t) => terms.includes(t)), s: terms.length ? P.terms.filter((t) => terms.includes(t)).length / terms.length : 0 }))
      .sort((a, b) => b.s - a.s || a.P.order - b.P.order);
    const top = scored.length ? scored[0].s : 0;
    if (top < +cfg.min || top === 0) return { handoff: true, terms, scored, top };
    const ties = scored.filter((x) => x.s === top);
    const pick = cfg.conflict === "newest" ? ties.slice().sort((a, b) => (a.P.updated < b.P.updated ? 1 : a.P.updated > b.P.updated ? -1 : a.P.order - b.P.order))[0] : ties[0];
    const sn = pick.P.sn, translated = q.lang !== "en", shortReply = translated && cfg.reply === "short";
    const text = translated ? ((shortReply ? sn.short : sn.say) || {})[q.lang] : sn.text;
    return { handoff: false, terms, scored, top, page: pick.P.url, facts: sn.facts, cond: shortReply ? null : sn.cond || null,
      cite: shortReply ? null : pick.P.url, text: text || sn.text, untranslated: translated && !text };
  }

  // Scoring against the hand marks.
  function judge(q, a) {
    const issues = [], E = q.expect;
    if (E.handoff) { if (!a.handoff) issues.push("missed handoff"); return issues; }
    if (a.handoff) { issues.push("needless handoff"); return issues; }
    const factsOk = Object.keys(E.facts).every((k) => a.facts[k] === E.facts[k]);
    if (!factsOk) { issues.push("wrong answer"); return issues; }
    if (E.cond && a.cond !== E.cond) issues.push("dropped condition");
    if (a.cite !== E.source) issues.push("missing citation");
    return issues;
  }
  function scoreAll(cfg) {
    const res = QUESTIONS.map((q) => { const a = answer(q, cfg); const issues = judge(q, a); return { q, a, issues, ok: !issues.length }; });
    const n = (f) => res.filter((x) => x.issues.some(f)).length;
    return { res, passed: res.filter((x) => x.ok).length,
      wrong: n((i) => i === "wrong answer" || i === "dropped condition"), cites: n((i) => i === "missing citation"),
      missed: n((i) => i === "missed handoff"), needless: n((i) => i === "needless handoff") };
  }

  // Rendering.
  let rel = "Prompt v7", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const site = (id) => SITES.find((S) => S.id === id);
  const LANG = { en: "English", es: "Spanish", de: "German" };
  const factLine = (f) => Object.keys(f).map((k) => `<span class="mono">${k}</span>: <b>${esc(f[k])}</b>`).join("<br>");
  function render() {
    $("sgt-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sgt-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Prompt v7"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("sgt-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong answer" : "wrong answers") + stat(A.cites, A.cites === 1 ? "missing citation" : "missing citations")
      + stat(A.missed, A.missed === 1 ? "missed handoff" : "missed handoffs") + stat(A.needless, A.needless === 1 ? "needless handoff" : "needless handoffs")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QUESTIONS.length ? "good" : "warn"})">${A.passed}<small> / ${QUESTIONS.length}</small></div><div class="small note">questions answered exactly as marked</div></div>`;
    if (rel === "Prompt v7") $("sgt-reg").textContent = "Prompt v7 is the baseline. A wrong answer includes a right fact with a dropped condition; a missing citation counts only when the facts are right.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.q.id);
      $("sgt-reg").innerHTML = `Against Prompt v7: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("sgt-traps").innerHTML = `<div class="label">Questions passed, by planted case</div>` + TRAPS.map((t) => {
      const xs = A.res.filter((x) => x.q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("sgt-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const q = x.q, a = x.a, S = site(q.site), E = q.expect;
      const mark = E.handoff ? '<span class="pill warn">hand off to a human</span>' : `${factLine(E.facts)}${E.cond ? `<br>must keep: <i>${esc(E.cond)}</i>` : ""}<br>cite <span class="mono">${E.source}</span>`;
      const reply = a.handoff ? '<span class="pill warn">escalates to a human</span>' : `${esc(a.text)}${a.untranslated ? ' <span class="note">(no translation stored, English shown)</span>' : ""}<div class="note" style="margin-top:4px">${factLine(a.facts)}${a.cond ? `<br>keeps: <i>${esc(a.cond)}</i>` : ""}</div>`;
      const cite = a.handoff ? '<span class="note">none</span>' : a.cite ? `<span class="mono">${a.cite}</span>` : '<span class="note">no link</span>';
      const ret = x.a.scored.slice(0, 3).map((r) => `<div class="row small" style="gap:8px;margin:2px 0"><span class="mono" style="min-width:160px">${r.P.url}${r.P.region ? " [" + r.P.region + "]" : ""}</span><div class="bar" style="flex:1;max-width:220px"><span style="width:${100 * r.s}%"></span></div><span class="mono">${r.s.toFixed(2)}</span><span class="note">${r.hit.join(", ") || "no shared words"}</span></div>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${q.id} · ${esc(q.text)}</b><span><span class="pill info">${q.trap}</span> ${x.ok ? '<span class="pill good">pass</span>' : x.issues.map((i) => `<span class="pill bad">${i}</span>`).join(" ")}</span></div>
        <div class="small note" style="margin:4px 0 8px">${S.name} (${S.host}), visitor region ${q.region}, ${LANG[q.lang]}${q.en ? `; English meaning: ‘${esc(q.en)}’` : ""}. ${q.why ? esc(q.why) : ""}</div>
        <div class="tablewrap"><table><thead><tr><th>Marked by hand</th><th>Bot reply</th><th>Cites</th></tr></thead><tbody><tr><td class="small">${mark}</td><td class="small">${reply}</td><td class="small">${cite}</td></tr></tbody></table></div>
        <details style="margin-top:8px"><summary class="small">Retrieval: words searched <span class="mono">${esc(a.terms.join(", "))}</span>, best match ${a.top.toFixed(2)}, threshold ${cfgOf(rel).min}</summary><div style="margin:6px 0">${ret}</div></details></div>`;
    }).join("") || '<p class="note">Every question passes on this version.</p>';
  }
  function renderStatic() {
    $("sgt-custom").innerHTML = `<div class="label">Build your own bot version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sgt-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sgt-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">A right reply states the marked fact, keeps any condition the page attaches to it, and links the page it came from, in every language. When the site never answers a question, the bot hands off to a human instead of answering from the nearest page; when a page does answer it, handing off counts against the bot. Prices come from the latest crawl. When two pages disagree, the one updated last is right. A page tagged for a region answers only visitors from that region.</div>
      <p class="note" style="margin:8px 0 0">Placeholder rules chosen for this demo, not SiteGPT's behaviour. The retriever is a word-overlap score: shared words divided by the question's words.</p>`;
    $("sgt-ref").innerHTML = SITES.map((S) => `<div class="label" style="margin-top:12px">${S.name} · ${S.host} · ${S.kind}</div><div class="tablewrap"><table><thead><tr><th>Page</th><th>Region</th><th>Updated</th><th>Crawls and text</th></tr></thead><tbody>${S.pages.map((p) => `<tr><td class="mono small">${p.url}</td><td class="small">${p.region || "all"}</td><td class="small mono">${p.updated}</td><td class="small">${p.snaps.map((s) => `<div><span class="mono">${s.crawled}</span> ${esc(s.text)}</div>`).join("")}</td></tr>`).join("")}</tbody></table></div>`).join("")
      + '<p class="note">Both sites, every page and every question are invented. The Spanish and German lines were written for this demo and have not been checked by a native speaker.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sgt-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("sgt-filter").onchange = () => { onlyBad = $("sgt-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sgt-c-" + k).onchange = () => { custom[k] = $("sgt-c-" + k).value; render(); }));
    render();
  });
})();
