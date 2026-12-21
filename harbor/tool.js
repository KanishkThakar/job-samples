/* Sitemap opportunity ranking test set (demo). Six invented sites, each with a generated sitemap and a list of
   candidate keywords with invented volume and difficulty. Hard cases are planted on purpose: tag and filter
   noise, a catalogue of near-identical product URLs, a site in two languages, a main service buried on one page,
   topics the site already covers under another slug, and one small clean site. Each site is marked by hand with
   what the business does and whether each candidate fits, is off-business or duplicates an existing page. A
   release is a set of ranking choices; it reads the sitemap, infers the business, drops covered topics and ranks
   three opportunities, which are then scored against the hand marks. All sites, URLs and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const pick = (R, a) => a[Math.floor(R() * a.length)];
  function posts(R, prefix, words, n) {
    const seen = new Set(), out = [];
    while (out.length < n) { const s = words.map((w) => pick(R, w)).join("-"); if (!seen.has(s)) { seen.add(s); out.push(prefix + s); } }
    return out;
  }

  // Invented sites. Sitemaps are generated; candidates carry invented monthly volume (vol) and difficulty (kd),
  // plus a hand mark: fit, off (does not fit the business) or dup (an existing page already covers it).
  function buildSites() {
    const R = rng(9417);
    const S = [];
    S.push({ id: "crumbhollow", domain: "crumbhollow.example", trap: "tag and filter noise", business: "baking classes",
      does: "Runs hands-on baking classes and workshops in one town.",
      urls: ["/", "/about", "/contact"].concat(
        ["sourdough-weekend", "croissant-day", "bread-basics", "pastry-evening", "pizza-dough-night", "cake-decorating", "gluten-free-bakes", "pie-masterclass", "focaccia-afternoon", "brioche-morning", "kids-cookie-club", "private-group-booking"].map((s) => "/classes/" + s),
        ["why-dough-rests", "our-flour-story", "starter-feeding-notes", "oven-spring-explained"].map((s) => "/blog/" + s),
        posts(R, "/tag/", [["rye", "spelt", "oat", "almond", "butter", "yeast", "honey", "seed", "malt", "cocoa"], ["flour", "sugar", "starter", "glaze", "crumb", "crust"], ["notes", "tips", "ideas", "list", "uses", "swaps"], ["2024", "2025", "2026", "archive", "all"]], 1500),
        Array.from({ length: 20 }, (_, i) => "/blog/page/" + (i + 2))),
      topics: [[/^\/classes\//, "baking classes"], [/^\/tag\//, "baking ingredients"], [/^\/blog\//, "baking classes"]],
      cands: [["kids baking class", 900, 18, "C", "fit"], ["croissant workshop", 700, 15, "C", "fit"], ["baking class gift voucher", 600, 14, "C", "fit"], ["bread making course", 1100, 28, "C", "fit"],
        ["weekend sourdough", 1300, 20, "C", "dup"], ["gluten free flour brands", 4000, 30, "I", "off"], ["cocoa powder types", 2600, 22, "I", "off"], ["yeast substitute", 5200, 41, "I", "off"]] });
    const acc = ["helmet", "lock", "light", "pump", "bell", "mudguard", "pannier", "bottle", "glove", "saddle", "mirror", "rack", "basket", "kickstand", "chain-oil", "tyre", "tube", "grip", "pedal", "phone-mount", "rain-cover", "seat-post"];
    const bikes = ["cargo-long", "cargo-box", "city-step", "city-low", "trail-one", "trail-two", "fold-mini", "fold-max", "commute-air", "commute-pro", "tour-flat", "tour-hill", "kids-first", "kids-teen", "trike-shop", "trike-family", "gravel-e", "road-e", "hybrid-e", "classic-e"];
    const colours = ["black", "white", "red", "teal", "sand", "olive", "navy", "grey", "orange", "plum"];
    S.push({ id: "ferrowick", domain: "ferrowick-bikes.example", trap: "near-identical product URLs", business: "e-bike sales and servicing",
      does: "Sells and services electric bikes from one workshop; accessories are a side line.",
      urls: ["/", "/contact", "/service/e-bike-service-plans", "/service/battery-check", "/service/repairs"].concat(
        acc.flatMap((a) => ["s", "m", "l", "xl", "one"].flatMap((z) => colours.map((c) => `/products/acc-${a}--${z}-${c}`))),
        bikes.flatMap((b) => ["s", "m", "l"].map((z) => `/products/ebike-${b}--${z}`)),
        ["cargo-ebike-guide", "battery-range-explained", "first-e-bike-checklist", "e-bike-commute-costs", "winter-riding", "charging-at-work", "hills-and-motors", "e-bike-insurance-basics", "kids-seat-on-ebikes", "service-intervals"].map((s) => "/guides/" + s)),
      topics: [[/^\/products\/acc-/, "bike accessories"], [/^\/(products\/ebike-|service\/|guides\/)/, "e-bike sales and servicing"]],
      cands: [["e-bike repair near me", 1800, 24, "E", "fit"], ["e-bike battery replacement", 1500, 26, "E", "fit"], ["used e-bike buying tips", 900, 19, "E", "fit"], ["e-bike trade in", 600, 17, "E", "fit"],
        ["cargo e-bike guide", 1400, 21, "E", "dup"], ["best bike lock", 9000, 45, "A", "off"], ["bike helmet sizes", 6500, 38, "A", "off"], ["bike light rules", 4200, 33, "A", "off"]] });
    const de = { "heat-pump-costs": "waermepumpe-kosten", "heat-pump-noise": "waermepumpe-laerm", "air-source-vs-ground-source": "luft-oder-erdwaerme", "heat-pump-grants": "foerderung-waermepumpe", "radiators-and-heat-pumps": "heizkoerper-und-waermepumpe" };
    S.push({ id: "lindqvast", domain: "lindqvast-heat.example", trap: "site in two languages", business: "heat pump installation",
      does: "Plans and installs heat pumps for homes, with a site in English and German.",
      urls: ["/en/", "/de/", "/en/services/heat-pump-installation", "/de/leistungen/waermepumpe-installation", "/en/services/annual-maintenance", "/de/leistungen/jaehrliche-wartung"].concat(
        Object.keys(de).map((s) => "/en/guides/" + s), Object.values(de).map((s) => "/de/ratgeber/" + s)),
      topics: [[/./, "heat pump installation"]],
      cands: [["heat pump installer reviews", 2400, 30, "H", "fit"], ["heat pump for old house", 1300, 22, "H", "fit"], ["wärmepumpe altbau", 2900, 27, "H", "fit"], ["heat pump maintenance checklist", 700, 16, "H", "fit"],
        ["wärmepumpe kosten", 8100, 35, "H", "dup"], ["wärmepumpe lärm", 3600, 24, "H", "dup"], ["heat pump noise", 2000, 23, "H", "dup"]] });
    S.push({ id: "brasswick", domain: "brasswick-plumbing.example", trap: "main service buried on one page", business: "emergency plumbing",
      does: "Emergency plumber and boiler repair; the blog is mostly home and garden posts.",
      urls: ["/", "/contact", "/services/emergency-boiler-repair"].concat(
        posts(R, "/blog/", [["easy", "quick", "budget", "weekend", "spring", "small"], ["garden", "shed", "fence", "patio", "planter", "decking"], ["ideas", "project", "makeover", "fix", "guide"]], 70)),
      topics: [[/^\/services\//, "emergency plumbing"], [/^\/blog\//, "garden and DIY"], [/^\/$/, "emergency plumbing"]],
      cands: [["emergency plumber", 6600, 40, "P", "fit"], ["boiler not working", 4400, 33, "P", "fit"], ["burst pipe what to do", 2100, 20, "P", "fit"], ["no hot water", 3300, 29, "P", "fit"],
        ["boiler repair emergency", 1700, 25, "P", "dup"], ["decking stain colours", 12000, 42, "G", "off"], ["fence painting tips", 5400, 30, "G", "off"], ["lawn edging", 4800, 28, "G", "off"]] });
    S.push({ id: "quillery", domain: "quillery-accounts.example", trap: "topics already covered", business: "accounting for freelancers",
      does: "Bookkeeping and tax returns for freelancers and small studios.",
      urls: ["/", "/pricing", "/contact", "/services/bookkeeping", "/services/self-assessment", "/services/vat-returns",
        "/guides/freelancer-tax-deadlines", "/guides/vat-registration-threshold", "/guides/expenses-you-can-claim", "/guides/invoice-template-freelancers", "/guides/payments-on-account"],
      topics: [[/./, "accounting for freelancers"]],
      cands: [["tax deadlines for freelancers", 5400, 25, "F", "dup"], ["expenses freelancers can claim", 3900, 24, "F", "dup"], ["freelancer invoice template", 4400, 30, "F", "dup"],
        ["accountant for freelancers", 2200, 27, "F", "fit"], ["switching accountant", 900, 15, "F", "fit"], ["bookkeeping for designers", 700, 14, "F", "fit"], ["late tax return penalty", 2600, 31, "F", "fit"]] });
    S.push({ id: "mapleborne", domain: "mapleborne-grooming.example", trap: "small clean site (should be easy)", business: "dog grooming",
      does: "A dog grooming salon with a few service pages.",
      urls: ["/", "/contact", "/services/full-groom", "/services/puppy-intro", "/services/nail-trim", "/services/de-shedding", "/prices", "/guides/how-often-to-groom"],
      topics: [[/./, "dog grooming"]],
      cands: [["dog grooming near me", 4400, 30, "D", "fit"], ["mobile dog groomer", 1600, 24, "D", "fit"], ["cat grooming", 1900, 26, "K", "off"], ["poodle grooming styles", 1200, 21, "D", "fit"]] });
    return S;
  }
  const SITES = buildSites();
  // Topic each candidate belongs to, as an invented keyword tool would classify it.
  const TOPIC = { C: "baking classes", I: "baking ingredients", E: "e-bike sales and servicing", A: "bike accessories", H: "heat pump installation", P: "emergency plumbing", G: "garden and DIY", F: "accounting for freelancers", D: "dog grooming", K: "cat grooming" };

  // Ranking choices a release can make.
  const OPTIONS = {
    noise: [["drop", "drop tag, filter and page URLs"], ["keep", "count every URL"]],
    collapse: [["family", "collapse product variants to one family"], ["none", "count every variant URL"]],
    business: [["weighted", "weight service pages when inferring the business"], ["count", "pick the most common topic"]],
    coverage: [["tokens", "covered if a page slug shares 60% of the keyword's words"], ["exact", "covered only if a slug equals the keyword"]],
    lang: [["all", "check coverage in every language"], ["en", "check coverage in English URLs only"]],
  };
  const LABEL = { noise: "URL noise", collapse: "Product variants", business: "Business inference", coverage: "Coverage check", lang: "Languages" };
  const RELEASES = {
    "Release A": { noise: "keep", collapse: "none", business: "count", coverage: "tokens", lang: "all" },
    "Release B": { noise: "drop", collapse: "family", business: "weighted", coverage: "exact", lang: "en" },
  };

  const STOP = new Set(["a", "the", "for", "of", "and", "to", "in", "near", "me", "how", "what", "is", "do", "best", "en", "de", "e"]);
  const translit = (s) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  const stem = (w) => (w.endsWith("sses") ? w.slice(0, -2) : w.endsWith("s") && !w.endsWith("ss") && w.length > 3 ? w.slice(0, -1) : w);
  const words = (s) => translit(s).split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map(stem);
  const slugOf = (u) => u.replace(/\/$/, "").split("/").pop().split("--")[0];
  const kwSlug = (k) => translit(k).replace(/[^a-z0-9]+/g, "-");

  function rank(site, cfg) {
    let urls = site.urls.slice();
    if (cfg.noise === "drop") urls = urls.filter((u) => !/\/(tag|category|page)\//.test(u) && !u.includes("?"));
    if (cfg.collapse === "family") urls = [...new Set(urls.map((u) => u.split("--")[0]))];
    const weight = {};
    urls.forEach((u) => { const t = (site.topics.find(([re]) => re.test(u)) || [null, "other"])[1]; weight[t] = (weight[t] || 0) + (cfg.business === "weighted" && /^\/([a-z]{2}\/)?(services|service|leistungen|classes)\//.test(u) ? 100 : 1); });
    const business = Object.keys(weight).sort((a, b) => weight[b] - weight[a] || (a < b ? -1 : 1))[0];
    const pages = site.urls.filter((u) => cfg.lang === "all" || !u.startsWith("/de/")).map(slugOf);
    const covered = (k) => cfg.coverage === "exact" ? pages.includes(kwSlug(k))
      : pages.some((p) => { const K = new Set(words(k)), P = new Set(words(p)); return [...K].filter((w) => P.has(w)).length / K.size >= 0.6; });
    // Relevance: full weight when the candidate's topic is the inferred business, a tenth otherwise.
    const scored = site.cands.filter(([k]) => !covered(k)).map(([k, vol, kd, t]) => {
      const rel = TOPIC[t] === business ? 1 : 0.1;
      return { k, vol, kd, rel, score: Math.round((vol / (kd + 10)) * rel * 10) / 10 };
    }).sort((a, b) => b.score - a.score || (a.k < b.k ? -1 : 1));
    return { business, weight, picks: scored.slice(0, 3), urlsUsed: urls.length };
  }

  function score(cfg) {
    return SITES.map((site) => {
      const r = rank(site, cfg), mark = Object.fromEntries(site.cands.map((c) => [c[0], c[4]]));
      const picks = r.picks.map((p) => Object.assign({ mark: mark[p.k] }, p));
      const bizOk = r.business === site.business, dups = picks.filter((p) => p.mark === "dup").length, offs = picks.filter((p) => p.mark === "off").length;
      return { site, r, picks, bizOk, dups, offs, ok: bizOk && picks.length === 3 && dups === 0 && offs === 0 };
    });
  }

  let rel = "Release A", custom = Object.assign({}, RELEASES["Release B"]), onlyBad = false;
  const cfgOf = (r) => (r === "Custom" ? custom : RELEASES[r]);
  const MARK = { fit: ["good", "fits the business"], off: ["bad", "misses the business"], dup: ["warn", "duplicates an existing page"] };

  function render() {
    $("hbz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((r) => `<button class="${r === rel ? "on" : ""}" data-r="${r}">${r}</button>`).join("");
    $("hbz-custom").style.display = rel === "Custom" ? "" : "none";
    const res = score(cfgOf(rel)), base = score(RELEASES["Release A"]);
    const sum = (f) => res.reduce((a, x) => a + f(x), 0), passed = sum((x) => (x.ok ? 1 : 0)), dups = sum((x) => x.dups), offs = sum((x) => x.offs), badBiz = sum((x) => (x.bizOk ? 0 : 1));
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("hbz-stats").innerHTML = stat(`${passed}<small> / ${SITES.length}</small>`, "sites with three good opportunities", passed < SITES.length)
      + stat(dups, dups === 1 ? "pick duplicates an existing page" : "picks duplicate existing pages", dups)
      + stat(offs, offs === 1 ? "pick misses the business" : "picks miss the business", offs)
      + stat(badBiz, badBiz === 1 ? "site read as the wrong business" : "sites read as the wrong business", badBiz);
    if (rel === "Release A") $("hbz-reg").textContent = "Release A is the baseline; other releases are compared with it. A site passes when the business is read right and all three picks fit and are not already covered.";
    else {
      const fixed = res.filter((x, i) => x.ok && !base[i].ok).map((x) => x.site.id), broke = res.filter((x, i) => !x.ok && base[i].ok).map((x) => x.site.id);
      $("hbz-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; newly fails <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("hbz-sites").innerHTML = res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const s = x.site, w = Object.entries(x.r.weight).sort((a, b) => b[1] - a[1]).map(([t, v]) => `${esc(t)} ${v}`).join(" · ");
      const rows = x.picks.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.k)}</td><td class="mono">${p.vol}</td><td class="mono">${p.kd}</td><td class="mono">${p.score}</td><td><span class="pill ${MARK[p.mark][0]}">${MARK[p.mark][1]}</span></td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${esc(s.domain)}</b><span><span class="pill info">${esc(s.trap)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="grid2 hbz-two" style="margin-top:8px"><div><div class="label">Hand mark</div><div class="small">${esc(s.does)}<br>Business: <b>${esc(s.business)}</b></div></div>
        <div><div class="label">Release read</div><div class="small">Business: <b style="color:var(--${x.bizOk ? "good" : "bad"})">${esc(x.r.business)}</b><br><span class="note">${x.r.urlsUsed} of ${s.urls.length} URLs counted; topic weights ${w}</span></div></div></div>
        <div class="tablewrap" style="min-width:0;overflow-x:auto;margin-top:8px"><table style="min-width:520px"><thead><tr><th>#</th><th>Opportunity</th><th>Volume</th><th>Difficulty</th><th>Score</th><th>Hand mark</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every site passes for this release.</p>';
  }
  function renderStatic() {
    $("hbz-custom").innerHTML = `<div class="label">Pick each ranking choice</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="hbz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("hbz-maps").innerHTML = SITES.map((s) => {
      const shown = s.urls.slice(0, 6).concat(s.urls.length > 12 ? s.urls.slice(-4) : s.urls.slice(6));
      const xml = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` + shown.map((u) => `  <url><loc>https://${s.domain}${u}</loc></url>`).join("\n") + (s.urls.length > shown.length ? `\n  <!-- ${s.urls.length - shown.length} more URLs -->` : "") + `\n</urlset>`;
      const cands = s.cands.map((c) => `<tr><td>${esc(c[0])}</td><td class="mono">${c[1]}</td><td class="mono">${c[2]}</td><td><span class="pill ${MARK[c[4]][0]}">${c[4]}</span></td></tr>`).join("");
      return `<div style="margin-top:12px"><div class="label">${esc(s.domain)} · ${s.urls.length} URLs</div><div class="grid2 hbz-two"><pre class="small" style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0">${esc(xml)}</pre><div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:380px"><thead><tr><th>Candidate</th><th>Vol</th><th>KD</th><th>Mark</th></tr></thead><tbody>${cands}</tbody></table></div></div></div>`;
    }).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("hbz-tabs").onclick = (e) => { const r = e.target.getAttribute && e.target.getAttribute("data-r"); if (r) { rel = r; render(); } };
    $("hbz-filter").onchange = () => { onlyBad = $("hbz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("hbz-c-" + k).onchange = () => { custom[k] = $("hbz-c-" + k).value; render(); }));
    render();
  });
})();
