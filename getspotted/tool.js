/* AI source discovery test set (demo). Three invented buyer queries, each scanned 4 times on 3 invented answer engines
   (Assistant 1, 2 and 3) in two markets, with the cited source pages recorded per scan. Hard cases are planted on
   purpose: a page cited once and never again, a page cited in one market only, a page that now redirects, a page
   rewritten since the scan, a page that is gone, forum threads that cannot take a placement, the same article under
   two URLs, two different articles that differ only by a query parameter, and stable sources that should rank first.
   Each source is hand-marked with its canonical URL, page status and whether a placement is possible. Each release
   builds an outreach list per query and market; it is scored for wrong targets, missed targets, duplicate entries and
   changed pages left unflagged, and for how much its list moves between single scans. Queries, pages, brands and
   engines are invented; all domains are .example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let t = seed >>> 0; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

  const ENGINES = ["Assistant 1", "Assistant 2", "Assistant 3"], RUNS = 4, MARKETS = ["US", "FR"], SLOTS = ENGINES.length * RUNS; // slot = run * 3 + engine
  const MIN_SHARE = 0.5; // a source is worth outreach when cited in at least half of the scans for that market
  // Sources per query. cites: how many of the 12 scans per market cite this exact URL. Hand marks: type, status, to
  // (redirect target), placement (can a brand be placed on this page), same (another URL of the same article).
  const QUERIES = [
    { id: "Q1", text: "best CRM for a five-person sales team", cat: "CRM", src: [
      { url: "https://saasledger.example/best-crm-small-teams", type: "listicle", status: "live", placement: true, cites: { US: 11, FR: 10 }, note: "stable round-up" },
      { url: "https://crmcompare.example/tallyfox-vs-brinwell", type: "X vs Y", status: "live", placement: true, cites: { US: 8, FR: 7 }, note: "stable comparison" },
      { url: "https://www.saasledger.example/best-crm-small-teams/?utm_source=feed", type: "listicle", status: "live", placement: true, cites: { US: 5, FR: 4 }, note: "same article as the round-up" },
      { url: "https://forum.salesfloor.example/t/which-crm-for-5-people/9912", type: "forum thread", status: "live", placement: false, cites: { US: 9, FR: 6 }, note: "forum thread, no placement" },
      { url: "https://dailybizwire.example/crm-roundup", type: "listicle", status: "live", placement: true, cites: { US: 1, FR: 0 }, fixed: { US: [1] }, note: "cited once" },
      { url: "https://outilsvente.example/meilleur-crm-petite-equipe", type: "listicle", status: "live", placement: true, cites: { US: 0, FR: 9 }, note: "cited in FR only" },
    ] },
    { id: "Q2", text: "best email marketing tool for a small online shop", cat: "Email marketing", src: [
      { url: "https://shopgrowth.example/email-tools-for-shops", type: "listicle", status: "live", placement: true, cites: { US: 10, FR: 9 }, note: "stable round-up" },
      { url: "https://mailstack.example/blog/best-email-tools", type: "listicle", status: "redirect", to: "https://mailstack.example/guides/email-tools", placement: true, cites: { US: 8, FR: 7 }, note: "now redirects" },
      { url: "https://ecomnotes.example/email-platforms", type: "listicle", status: "rewritten", placement: true, cites: { US: 7, FR: 6 }, note: "rewritten since the scan" },
      { url: "https://reviewhub.example/review?id=mailorca", type: "review", status: "live", placement: true, cites: { US: 7, FR: 6 }, note: "one review on a shared path" },
      { url: "https://reviewhub.example/review?id=sendwell", type: "review", status: "live", placement: true, cites: { US: 6, FR: 7 }, note: "a different review on the same path" },
      { url: "https://techdigest.example/email-picks", type: "listicle", status: "live", placement: true, cites: { US: 0, FR: 1 }, fixed: { FR: [2] }, note: "cited once" },
    ] },
    { id: "Q3", text: "project management tool for a design agency", cat: "Project management", src: [
      { url: "https://agencyops.example/pm-tools-for-agencies", type: "listicle", status: "live", placement: true, cites: { US: 12, FR: 11 }, note: "stable round-up" },
      { url: "http://www.agencyops.example/pm-tools-for-agencies", type: "listicle", status: "live", placement: true, cites: { US: 4, FR: 5 }, note: "same article, old scheme and www" },
      { url: "https://pmweekly.example/top-pm-apps", type: "listicle", status: "gone", placement: false, cites: { US: 6, FR: 5 }, note: "page now returns not found" },
      { url: "https://community.designdesk.example/threads/pm-tool-advice/9981", type: "forum thread", status: "live", placement: false, cites: { US: 7, FR: 8 }, note: "forum thread, no placement" },
      { url: "https://projectpro.example/agency-stack-guide", type: "X vs Y", status: "live", placement: true, cites: { US: 8, FR: 0 }, note: "cited in US only" },
      { url: "https://studioflow.example/plankit-vs-taskmoor", type: "X vs Y", status: "live", placement: true, cites: { US: 6, FR: 6 }, note: "stable comparison" },
    ] },
  ];
  // Place each source's citations in scan slots with a seeded RNG, so the scan log is fixed and repeatable.
  (function buildScans() {
    let seed = 9301;
    QUERIES.forEach((Q) => Q.src.forEach((s) => { s.hit = {}; MARKETS.forEach((m) => {
      const r = rng(seed++), idx = Array.from({ length: SLOTS }, (_, i) => i);
      for (let i = SLOTS - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      const on = new Set(s.fixed && s.fixed[m] ? s.fixed[m] : idx.slice(0, s.cites[m])); s.hit[m] = Array.from({ length: SLOTS }, (_, i) => on.has(i));
    }); }));
  })();

  // URL handling. Gold canonical form: https, no www, no trailing slash, tracking parameters removed, other parameters kept.
  function normUrl(u, mode) {
    if (mode === "none") return u;
    const m = u.match(/^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)(\?[^#]*)?/i);
    const path = m[2].replace(/\/+$/, "");
    let q = "";
    if (mode === "tracking" && m[3]) { const keep = m[3].slice(1).split("&").filter((p) => !/^utm_/i.test(p)); q = keep.length ? "?" + keep.join("&") : ""; }
    return "https://" + m[1].toLowerCase() + path + q;
  }
  const GOLD = { min: "half", runs: "all", market: "per", norm: "tracking", status: "check", forum: "drop" };
  const RELEASES = {
    "Release A": { min: "any", runs: "first", market: "pooled", norm: "none", status: "ignore", forum: "keep" },
    "Release B": { min: "half", runs: "all", market: "per", norm: "all", status: "check", forum: "drop" },
  };
  const OPTIONS = {
    min: [["any", "cited at least once"], ["half", "cited in at least half the scans"]],
    runs: [["first", "first scan run only"], ["all", "all 4 scan runs"]],
    market: [["pooled", "pool both markets"], ["per", "one list per market"]],
    norm: [["none", "exact URL"], ["all", "drop www, slash and every query parameter"], ["tracking", "drop www, slash and tracking parameters"]],
    status: [["ignore", "use URLs as scanned"], ["check", "follow redirects, drop gone pages, flag rewritten"]],
    forum: [["keep", "keep forum threads"], ["drop", "drop pages that cannot take a placement"]],
  };
  const LABEL = { min: "Keep a source when", runs: "Scan runs used", market: "Markets", norm: "Duplicate URLs", status: "Page status check", forum: "Forum threads" };
  let custom = Object.assign({}, RELEASES["Release B"]);

  // Builds the outreach list for one query and market. runSet: which runs count.
  function buildList(Q, market, cfg, runSet) {
    const runs = runSet || (cfg.runs === "first" ? [0] : [0, 1, 2, 3]), mk = cfg.market === "pooled" ? MARKETS : [market];
    const groups = new Map();
    Q.src.forEach((s) => {
      if (cfg.status === "check" && s.status === "gone") return;
      if (cfg.forum === "drop" && !s.placement && s.status !== "gone") return;
      const target = cfg.status === "check" && s.status === "redirect" ? s.to : s.url, key = normUrl(target, cfg.norm);
      if (!groups.has(key)) groups.set(key, { key, members: [], scans: new Set() });
      const g = groups.get(key); g.members.push(s);
      mk.forEach((m) => runs.forEach((r) => ENGINES.forEach((_, e) => { const i = r * 3 + e; if (s.hit[m][i]) g.scans.add(m + i); })));
    });
    const total = mk.length * runs.length * ENGINES.length;
    return [...groups.values()].map((g) => Object.assign(g, { share: g.scans.size / total, n: g.scans.size, total,
      flag: cfg.status === "check" ? g.members.map((s) => (s.status === "redirect" ? "redirected, pitch the new URL" : s.status === "rewritten" ? "rewritten, re-scan before pitching" : "")).filter(Boolean).join("; ") : "" }))
      .filter((g) => (cfg.min === "any" ? g.n > 0 : g.share >= MIN_SHARE - 1e-12)).sort((a, b) => b.share - a.share || (a.key < b.key ? -1 : 1));
  }
  // Scoring one release against the gold list. Each listed entry is mapped to the gold canonical URL of its members.
  const goldKey = (s) => normUrl(s.status === "redirect" ? s.to : s.url, "tracking");
  function score(cfg) {
    const cells = [];
    QUERIES.forEach((Q) => MARKETS.forEach((m) => {
      const gold = buildList(Q, m, GOLD), goldKeys = gold.map((g) => g.key), list = buildList(Q, m, cfg);
      const items = list.map((e) => {
        const keys = [...new Set(e.members.map(goldKey))], inGold = keys.filter((k) => goldKeys.includes(k));
        const changed = e.members.some((s) => s.status === "redirect" || s.status === "rewritten");
        return { e, keys, inGold, wrong: inGold.length === 0, unflagged: changed && !e.flag };
      });
      const covered = new Map(); items.forEach((it) => it.inGold.forEach((k) => covered.set(k, (covered.get(k) || 0) + 1)));
      // A merged entry that stands for two gold sources reaches one editor only: the first listed URL's page.
      const reached = new Set(); items.forEach((it) => { if (it.inGold.length) { const p = goldKey(it.e.members[0]); reached.add(it.inGold.includes(p) ? p : it.inGold[0]); } });
      const missed = goldKeys.filter((k) => !reached.has(k));
      const dups = [...covered.values()].reduce((s, c) => s + Math.max(0, c - 1), 0);
      cells.push({ Q, m, gold, list, items, missed, dups, wrong: items.filter((i) => i.wrong).length, unflagged: items.filter((i) => i.unflagged).length });
    }));
    const sum = (f) => cells.reduce((s, c) => s + f(c), 0);
    // Stability: build the list from each single run and count distinct lists per query and market.
    const distinct = cells.map((c) => new Set([0, 1, 2, 3].map((r) => buildList(c.Q, c.m, cfg, cfg.runs === "first" ? [r] : null).map((g) => g.key).join("|"))).size);
    return { cells, wrong: sum((c) => c.wrong), missed: sum((c) => c.missed.length), dups: sum((c) => c.dups), unflagged: sum((c) => c.unflagged),
      goldTotal: sum((c) => c.gold.length), clean: cells.filter((c) => !c.wrong && !c.missed.length && !c.dups && !c.unflagged).length, distinct, unstable: distinct.filter((d) => d > 1).length };
  }

  // Rendering.
  const $ = (id) => document.getElementById(id);
  let rel = "Release A", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function dots(s, m) {
    return `<span class="gsq-dots" title="${m}: cited in ${s.cites[m]} of ${SLOTS} scans">${s.hit[m].map((h, i) => `<i class="${h ? "on" : ""}${i % 3 === 0 && i ? " gap" : ""}"></i>`).join("")}</span>`;
  }
  function render() {
    $("gsq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("gsq-custom").style.display = rel === "Custom" ? "" : "none";
    const S = score(cfgOf(rel)), base = score(RELEASES["Release A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("gsq-stats").innerHTML = stat(S.wrong, "wrong outreach targets", S.wrong) + stat(S.missed, `missed targets (of ${S.goldTotal})`, S.missed) + stat(S.dups, "duplicate entries", S.dups)
      + stat(S.unflagged, "redirected or rewritten pages not flagged", S.unflagged)
      + `<div class="card"><div class="stat" style="color:var(--${S.unstable ? "bad" : "good"})">${S.unstable}<small> / ${S.cells.length}</small></div><div class="small note">query and market lists that change between single scan runs</div></div>`;
    if (rel === "Release A") $("gsq-reg").textContent = `Release A is the baseline. ${S.clean} of ${S.cells.length} query and market lists match the hand-marked list exactly.`;
    else {
      const fixed = S.cells.filter((c, i) => isClean(c) && !isClean(base.cells[i])).map((c) => c.Q.id + " " + c.m), broke = S.cells.filter((c, i) => !isClean(c) && isClean(base.cells[i])).map((c) => c.Q.id + " " + c.m);
      $("gsq-reg").innerHTML = `${S.clean} of ${S.cells.length} lists match the hand-marked list. Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("gsq-list").innerHTML = S.cells.filter((c) => !onlyBad || !isClean(c)).map((c) => {
      const rows = c.items.map((it) => {
        const why = it.wrong ? `<span class="pill bad">wrong target</span> ${esc(it.e.members.map((s) => s.note).join("; "))}` : it.inGold.length > 1 ? '<span class="pill bad">merges different articles</span>' : '<span class="pill good">in hand-marked list</span>';
        return `<tr><td class="mono small gsq-url">${esc(it.e.key)}</td><td class="mono small">${it.e.n} / ${it.e.total}</td><td class="small">${why}${it.unflagged ? ' <span class="pill warn">changed page not flagged</span>' : ""}${it.e.flag ? ` <span class="pill info">${esc(it.e.flag)}</span>` : ""}</td></tr>`;
      }).join("");
      const ok = isClean(c);
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.Q.id} · ${c.m} · ‘${esc(c.Q.text)}’</b><span>${ok ? '<span class="pill good">matches</span>' : '<span class="pill bad">differs</span>'}</span></div>
        <div class="label" style="margin-top:8px">${esc(rel)} outreach list</div><div class="tablewrap gsq-scroll"><table><thead><tr><th>Source</th><th>Scans citing</th><th>Check</th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="small">none</td></tr>'}</tbody></table></div>
        ${c.missed.length ? `<div class="err small" style="margin-top:6px">Missed: ${c.missed.map(esc).join(", ")}</div>` : ""}${c.dups ? `<div class="err small">${c.dups} duplicate ${c.dups === 1 ? "entry" : "entries"} for the same article.</div>` : ""}
        <div class="small note" style="margin-top:4px">Hand-marked list: ${c.gold.map((g) => `${esc(g.key)} (${g.n}/${g.total})`).join(", ")}. Single-run lists: ${S.distinct[S.cells.indexOf(c)]} distinct of 4 runs.</div></div>`;
    }).join("") || '<p class="note">Every list matches for this release.</p>';
  }
  const isClean = (c) => !c.wrong && !c.missed.length && !c.dups && !c.unflagged;
  function renderStatic() {
    $("gsq-custom").innerHTML = `<div class="label">Build your own release</div><div class="gsq-split">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="gsq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("gsq-scan").innerHTML = `<div class="label">Scan log: every cited URL, 12 scans per market (4 runs of ${ENGINES.join(", ")})</div>` + QUERIES.map((Q) => `<div class="small" style="margin-top:8px"><b>${Q.id} · ${esc(Q.cat)}</b> ‘${esc(Q.text)}’</div>
      <div class="tablewrap gsq-scroll"><table><thead><tr><th>URL as cited</th><th>Hand marks</th><th>US</th><th>FR</th></tr></thead><tbody>${Q.src.map((s) => `<tr><td class="mono small gsq-url">${esc(s.url)}</td>
      <td class="small">${esc(s.type)}, ${esc(s.status)}${s.to ? " to " + esc(s.to) : ""}, placement ${s.placement ? "possible" : "not possible"}<div class="note">${esc(s.note)}</div></td><td>${dots(s, "US")}</td><td>${dots(s, "FR")}</td></tr>`).join("")}</tbody></table></div>`).join("")
      + `<div class="small note" style="margin-top:6px">Each dot is one scan, grouped by run (3 engines per run). Filled: the URL was cited. Hand-marked rule: a source belongs on the list for a market when its canonical page is live or redirected, can take a placement, and is cited in at least half of that market's 12 scans.</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("gsq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("gsq-filter").onchange = () => { onlyBad = $("gsq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("gsq-c-" + k).onchange = () => { custom[k] = $("gsq-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { QUERIES, GOLD, RELEASES, buildList, score, normUrl }; // Node test hook
})();
