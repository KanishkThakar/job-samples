/* Keyword filter and article check test set (demo). Five invented small-business sites on .example domains, each with
   its markets, its own existing pages, the facts it states, a list of candidate keywords and one drafted article.
   Hard cases are planted on purpose: a product named with a common word, a shop that sells in two countries with
   different spellings, a keyword one of the site's own pages already targets, keywords whose top results are mostly
   forum threads, and article claims the site never makes. Every keyword is marked by hand keep or drop, and every
   site lists the claims an article may make. Each pipeline release is a set of behaviours; the tool runs it over every
   site and reports kept keywords that should be dropped, dropped keywords that should be kept, duplicate targets and
   invented claims. Sites, keywords and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // k: keyword; bw: contains the product's common-word name; cat: also names the product category;
  // sp: spelling market (UK or US) when the spelling differs by country; own: existing page on the site that targets it;
  // forum: share of the top 10 results that are forum threads (invented); keep: hand label; why: reason for the label.
  const SITES = [
    { id: "S1", name: "Harbor Lantern", host: "harborlantern.example", what: "soy candles; the main product is called Ember", markets: ["US"],
      pages: ["/blog/fall-candle-scents"],
      facts: { f1: ["wax", "soy wax"], f2: ["burn time (hours)", 40], f3: ["ships to", "US only"] },
      kws: [
        { k: "ember candle burn time", bw: 1, cat: 1, forum: 0.2, keep: 1, why: "names the product and its category" },
        { k: "ember meaning", bw: 1, cat: 0, forum: 0.1, keep: 0, why: "common word; searchers want a dictionary" },
        { k: "ember color palette", bw: 1, cat: 0, forum: 0.3, keep: 0, why: "common word; a design topic" },
        { k: "fall candle scents", own: "/blog/fall-candle-scents", forum: 0.2, keep: 0, why: "own page already targets it" },
        { k: "how to fix candle tunneling", forum: 0.4, keep: 1, why: "plain how-to in the site's topic" }],
      claims: [{ t: "Ember is poured from soy wax.", src: "f1", v: "soy wax" }, { t: "Ember burns for about 55 hours.", src: "f2", v: 55 },
        { t: "Every order comes with a free brass lid.", src: null }] },
    { id: "S2", name: "Quillmere", host: "quillmere.example", what: "planners and notebooks", markets: ["UK", "US"],
      pages: ["/notebooks/dot-grid"],
      facts: { q1: ["sells in", "UK and US"], q2: ["sizes", "A5 and A4"] },
      kws: [
        { k: "colour coded planner", sp: "UK", forum: 0.3, keep: 1, why: "UK spelling, site sells in the UK" },
        { k: "color coded planner", sp: "US", forum: 0.3, keep: 1, why: "US spelling, site sells in the US" },
        { k: "personalised notebook", sp: "UK", forum: 0.2, keep: 1, why: "UK spelling, site sells in the UK" },
        { k: "best planner reddit", forum: 0.9, keep: 0, why: "top results are forum threads" },
        { k: "dot grid notebook", own: "/notebooks/dot-grid", forum: 0.2, keep: 0, why: "own page already targets it" }],
      claims: [{ t: "Quillmere ships planners to the UK and US.", src: "q1", v: "UK and US" }, { t: "Every planner comes in A5 and A4.", src: "q2", v: "A5 and A4" }] },
    { id: "S3", name: "Tidewell", host: "tidewellpets.example", what: "dog food", markets: ["US"],
      pages: [],
      facts: { t1: ["made", "in small batches"], t2: ["price per bag (USD)", 29] },
      kws: [
        { k: "organise pet food storage", sp: "UK", forum: 0.3, keep: 0, why: "UK spelling, site sells only in the US" },
        { k: "grain free dog food for puppies", forum: 0.4, keep: 1, why: "plain topic the site covers" },
        { k: "is grain free dog food bad forum", forum: 0.8, keep: 0, why: "top results are forum threads" },
        { k: "tidewell dog food review", forum: 0.1, keep: 1, why: "brand name is not a common word" }],
      claims: [{ t: "Tidewell is made in small batches.", src: "t1", v: "in small batches" }, { t: "A bag costs $24.", src: "t2", v: 24 },
        { t: "Every recipe is vet approved.", src: null }] },
    { id: "S4", name: "Fernhollow", host: "fernhollow.example", what: "garden tools", markets: ["UK"],
      pages: ["/guides/garden-tool-storage"],
      facts: { g1: ["blades", "carbon steel"], g2: ["sells in", "UK only"] },
      kws: [
        { k: "best pruning shears", forum: 0.3, keep: 1, why: "plain buying topic" },
        { k: "how to sharpen secateurs", forum: 0.4, keep: 1, why: "plain how-to" },
        { k: "garden colour schemes", sp: "UK", forum: 0.2, keep: 1, why: "UK spelling, site sells in the UK" },
        { k: "garden color planner", sp: "US", forum: 0.2, keep: 0, why: "US spelling, site sells only in the UK" },
        { k: "garden tool storage ideas", own: "/guides/garden-tool-storage", forum: 0.3, keep: 0, why: "own page already targets it" },
        { k: "pruning shears vs loppers forum", forum: 0.75, keep: 0, why: "top results are forum threads" }],
      claims: [{ t: "Fernhollow blades are carbon steel.", src: "g1", v: "carbon steel" }] },
    { id: "S5", name: "Plumvale", host: "plumvale.example", what: "yoga mats", markets: ["US"],
      pages: ["/care/clean-your-mat"],
      facts: { p1: ["mat thickness (mm)", 6] },
      kws: [
        { k: "non slip yoga mat", forum: 0.2, keep: 1, why: "plain buying topic" },
        { k: "how to clean a yoga mat", own: "/care/clean-your-mat", forum: 0.3, keep: 0, why: "own page already targets it" },
        { k: "yoga mat thickness guide", forum: 0.3, keep: 1, why: "plain guide" }],
      claims: [{ t: "Plumvale mats are 6 mm thick.", src: "p1", v: 6 }] },
    { id: "S6", name: "Copperline", host: "copperline.example", what: "coffee grinders (simple site, should pass)", markets: ["US"],
      pages: [],
      facts: { c1: ["burrs", "steel conical burrs"], c2: ["grind settings", 30] },
      kws: [
        { k: "burr vs blade coffee grinder", forum: 0.4, keep: 1, why: "plain buying topic" },
        { k: "grind size for french press", forum: 0.3, keep: 1, why: "plain how-to" }],
      claims: [{ t: "Copperline grinders use steel conical burrs.", src: "c1", v: "steel conical burrs" }, { t: "There are 30 grind settings.", src: "c2", v: 30 }] },
  ];
  const FORUM_CUT = 0.7;

  const OPTIONS = {
    common: [["ignore", "keep any keyword with the product name"], ["context", "keep only with a category word"]],
    spell: [["one", "merge spellings into US English"], ["market", "keep a spelling only where the site sells"]],
    own: [["ignore", "ignore the site's own pages"], ["drop", "drop keywords an own page targets"]],
    forum: [["ignore", "ignore result type"], ["drop", "drop when 70% or more of top results are forums"]],
    claims: [["trust", "publish the draft as written"], ["numbers", "check numeric claims only"], ["all", "check every claim against site facts"]],
  };
  const LABEL = { common: "Common-word product names", spell: "Two-country spelling", own: "Keywords own pages target", forum: "Forum-heavy results", claims: "Article claims" };
  const RELEASES = {
    "Release A": { common: "ignore", spell: "one", own: "drop", forum: "ignore", claims: "trust" },
    "Release B": { common: "context", spell: "market", own: "ignore", forum: "drop", claims: "all" },
  };
  let ver = "Release A", custom = Object.assign({}, RELEASES["Release B"]), onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // The pipeline under test: returns [keep, reason] for one keyword.
  function filterKw(cfg, site, w) {
    if (w.bw && cfg.common === "context" && !w.cat) return [false, "common word without category"];
    if (w.sp) {
      if (cfg.spell === "one" && w.sp === "UK") return [false, "merged into US spelling"];
      if (cfg.spell === "market" && site.markets.indexOf(w.sp) < 0) return [false, "spelling for a market the site does not sell in"];
    }
    if (w.own && cfg.own === "drop") return [false, "own page targets it"];
    if (w.forum >= FORUM_CUT && cfg.forum === "drop") return [false, "forum-heavy results"];
    return [true, "kept"];
  }
  const supported = (site, c) => c.src !== null && site.facts[c.src] && site.facts[c.src][1] === c.v;
  function keepClaim(cfg, c) {
    if (cfg.claims === "trust") return true;
    if (cfg.claims === "numbers" && typeof c.v !== "number") return true;
    return null; // checked: kept only if supported
  }

  function runSite(cfg, site) {
    const kw = site.kws.map((w) => { const [k, r] = filterKw(cfg, site, w); return { w, k, r, wrongKeep: k && !w.keep, wrongDrop: !k && !!w.keep, dup: k && !!w.own }; });
    const cl = site.claims.map((c) => { const ok = supported(site, c), pol = keepClaim(cfg, c), kept = pol === null ? ok : pol; return { c, ok, kept, invented: kept && !ok, dropped: !kept }; });
    const n = { wrongKeep: kw.filter((x) => x.wrongKeep).length, wrongDrop: kw.filter((x) => x.wrongDrop).length, dup: kw.filter((x) => x.dup).length, invented: cl.filter((x) => x.invented).length };
    return { site, kw, cl, n, pass: !n.wrongKeep && !n.wrongDrop && !n.dup && !n.invented };
  }
  function runAll(cfg) {
    const res = SITES.map((s) => runSite(cfg, s)), sum = (k) => res.reduce((a, r) => a + r.n[k], 0);
    const kept = res.reduce((a, r) => a + r.kw.filter((x) => x.k).length, 0);
    return { res, kept, wrongKeep: sum("wrongKeep"), wrongDrop: sum("wrongDrop"), dup: sum("dup"), invented: sum("invented"), passed: res.filter((r) => r.pass).length };
  }
  const TRAP = (w) => (w.bw ? "common-word product name" : w.sp ? "two-country spelling" : w.own ? "own page targets it" : w.forum >= FORUM_CUT ? "forum-heavy results" : "plain keyword");

  function stat(v, label, bad) { return `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${label}</div></div>`; }
  function render() {
    $("bpk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("bpk-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(cfgOf(ver)), base = runAll(RELEASES["Release A"]);
    $("bpk-stats").innerHTML = stat(A.wrongKeep, "kept keywords that should be dropped", A.wrongKeep) + stat(A.wrongDrop, "dropped keywords that should be kept", A.wrongDrop)
      + stat(A.dup, "duplicate targets (an own page already targets it)", A.dup) + stat(A.invented, "invented claims left in articles", A.invented)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SITES.length ? "good" : "warn"})">${A.passed}<small> / ${SITES.length}</small></div><div class="small note">sites with no problem</div></div>`;
    if (ver === "Release A") $("bpk-reg").textContent = "Release A is the baseline. A site passes when its kept keywords match the hand labels exactly, no kept keyword is already targeted by an own page, and every claim left in its article is a site fact.";
    else {
      const fx = A.res.filter((r, i) => r.pass && !base.res[i].pass).map((r) => r.site.id), br = A.res.filter((r, i) => !r.pass && base.res[i].pass).map((r) => r.site.id);
      $("bpk-reg").innerHTML = `Against Release A: sites fixed <b>${fx.join(", ") || "none"}</b>; sites broken <b>${br.join(", ") || "none"}</b>.`;
    }
    const traps = [];
    A.res.forEach((r) => r.kw.forEach((x) => { const t = TRAP(x.w); let e = traps.find((y) => y.t === t); if (!e) traps.push((e = { t, n: 0, p: 0 })); e.n++; if (!x.wrongKeep && !x.wrongDrop && !x.dup) e.p++; }));
    const cAll = A.res.reduce((a, r) => a.concat(r.cl), []), cOk = cAll.filter((x) => !x.invented && (x.kept || !x.ok)).length;
    traps.push({ t: "article claims", n: cAll.length, p: cOk });
    $("bpk-traps").innerHTML = `<div class="label">Items handled right, by planted case</div>` + traps.map((e) => `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${e.t}</span><div class="bar" style="flex:1"><span style="width:${(100 * e.p) / e.n}%;background:var(--${e.p === e.n ? "good" : "bad"})"></span></div><span class="mono">${e.p}/${e.n}</span></div>`).join("");
    $("bpk-sites").innerHTML = A.res.filter((r) => !onlyBad || !r.pass).map((r) => {
      const s = r.site;
      const rows = r.kw.map((x) => {
        const pill = x.wrongKeep ? '<span class="pill bad">kept, should drop</span>' : x.wrongDrop ? '<span class="pill bad">dropped, should keep</span>' : '<span class="pill good">right</span>';
        return `<tr><td class="mono">${esc(x.w.k)}</td><td>${TRAP(x.w)}</td><td>${x.w.keep ? "keep" : "drop"} <span class="note">(${esc(x.w.why)})</span></td><td>${x.k ? "keep" : "drop"} <span class="note">(${esc(x.r)})</span></td><td>${pill}${x.dup ? ' <span class="pill warn">duplicate target ' + esc(x.w.own) + "</span>" : ""}</td></tr>`;
      }).join("");
      const claims = r.cl.map((x) => `<li>${esc(x.c.t)} ${x.ok ? '<span class="pill good">site fact</span>' : '<span class="pill warn">not a site fact</span>'} ${x.invented ? '<span class="pill bad">published</span>' : x.dropped ? '<span class="pill info">removed</span>' : ""}</li>`).join("");
      const facts = Object.values(s.facts).map((f) => `${esc(f[0])}: ${esc(f[1])}`).join("; ");
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${s.id} · ${esc(s.name)} <span class="mono small">${s.host}</span></b><span class="small">${esc(s.what)} · sells in ${s.markets.join(" and ")}</span></div>
        <div class="meta">Own pages: ${s.pages.length ? s.pages.map(esc).join(", ") : "none"} · Facts the site states: ${facts}</div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Keyword</th><th>Planted case</th><th>Hand label</th><th>Pipeline</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="label" style="margin-top:8px">Claims in the drafted article</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${claims}</ul></div>`;
    }).join("") || '<p class="note">Every site passes for this release.</p>';
  }
  function renderStatic() {
    $("bpk-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="bpk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("bpk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("bpk-filter").onchange = () => { onlyBad = $("bpk-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("bpk-c-" + k).onchange = () => { custom[k] = $("bpk-c-" + k).value; render(); }));
    render();
  });
})();
