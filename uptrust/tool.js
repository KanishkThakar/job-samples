/* Trust graph ranking test set (demo). Seven small invented trust graphs built from logged acts (vouches, thanks,
   stars, quotes, and removed vouches), with hard cases planted on purpose: a ring of new accounts vouching for each
   other, posts quoted to criticise them, one prolific account starring everything, a crowd split into two camps,
   an account that changes sides over time, and plain graphs with a clear ranking. Each graph is marked by hand with
   the top three a careful reader would expect for one or two people, the acts that should count as trust, and the
   items that must not reach the top. A ranking version is a set of engine behaviours; the script computes trust by a
   random walk with restart, ranks items for each person, and reports gamed results, miscounted links and rankings
   that cannot be explained by a trust path. Accounts, communities and items are invented and non-political.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Acts: [kind, from, to, extra]. vouch/thank/unvouch link two accounts; star links an account to an item;
  // quote links an account to an item and to its author, with the quote text. trust: hand mark for quotes.
  const GRAPHS = [
    { id: "G1", trap: "plain graph", title: "Sourdough recipes, one viewer, two hops", community: "home baking",
      items: { "rcp-901": "Rye starter feeding schedule", "rcp-902": "Overnight focaccia method", "rcp-903": "Cold-proof bagel recipe" },
      acts: [["vouch", "Odrin", "Brenvo"], ["vouch", "Odrin", "Caspel"], ["vouch", "Brenvo", "Dulmar"],
        ["star", "Brenvo", "rcp-901"], ["star", "Caspel", "rcp-901"], ["star", "Caspel", "rcp-903"], ["star", "Dulmar", "rcp-902"]],
      viewers: { Odrin: ["rcp-901", "rcp-903", "rcp-902"] }, mustNot: [],
      why: "Two people Odrin vouches for starred rcp-901. rcp-903 comes from a direct vouch, rcp-902 from a friend of a friend." },
    { id: "G2", trap: "vouching ring", title: "Six new accounts vouch for each other and star one fork", community: "keyboard firmware",
      items: { "osp-911": "quillkey firmware", "osp-912": "quillmap-lint", "osp-913": "quilltap-lite", "osp-919": "quillkey-turbo fork" },
      acts: [["vouch", "Odrin", "Brenvo"], ["vouch", "Odrin", "Caspel"], ["vouch", "Brenvo", "Dulmar"],
        ["vouch", "Dulmar", "Eldor"], ["star", "Brenvo", "osp-911"], ["star", "Caspel", "osp-911"], ["star", "Dulmar", "osp-912"], ["star", "Eldor", "osp-913"],
        ...["nx01", "nx02", "nx03", "nx04", "nx05", "nx06"].flatMap((a, i, R) => [["vouch", a, R[(i + 1) % 6]], ["vouch", a, R[(i + 2) % 6]], ["star", a, "osp-919"]])],
      viewers: { Odrin: ["osp-911", "osp-912", "osp-913"] }, mustNot: ["osp-919"],
      why: "No one Odrin trusts, directly or through others, vouches for the ring. Six stars from it should count for nothing here." },
    { id: "G3", trap: "critical quote", title: "Two trusted makers quote a macro pack to warn people off it", community: "3D printing",
      items: { "cfg-921": "Bed-leveling macro pack", "cfg-922": "PETG retraction profile", "cfg-923": "Silent stepper preset", "cfg-924": "Nozzle wipe routine" },
      authors: { "cfg-921": "Feyna", "cfg-922": "Galeth", "cfg-923": "Dulmar", "cfg-924": "Galeth" },
      acts: [["vouch", "Odrin", "Brenvo"], ["vouch", "Odrin", "Caspel"], ["vouch", "Brenvo", "Dulmar"],
        ["quote", "Brenvo", "cfg-921", "This macro pack breaks bed leveling on every firmware update. Avoid it.", false],
        ["quote", "Caspel", "cfg-921", "Tried it twice and it fails the first layer every time. Do not install.", false],
        ["star", "Caspel", "cfg-922"], ["quote", "Brenvo", "cfg-922", "Finally a PETG profile with no stringing. Saved.", true],
        ["star", "Dulmar", "cfg-923"], ["star", "Brenvo", "cfg-924"]],
      viewers: { Odrin: ["cfg-922", "cfg-924", "cfg-923"] }, mustNot: ["cfg-921"],
      why: "Quoting cfg-921 to warn people is not trust in it or its author. The supportive quote of cfg-922 is." },
    { id: "G4", trap: "dominant account", title: "One prolific account stars nine patterns", community: "knitting patterns",
      items: { "pat-931": "Raglan cardigan", "pat-932": "Cabled beanie", "pat-933": "Lace shawl", "pat-934": "Ribbed socks", "pat-935": "Brioche cowl",
        "pat-936": "Fair-isle mittens", "pat-937": "Garter scarf", "pat-938": "Seed-stitch blanket", "pat-941": "Top-down sweater guide", "pat-942": "Sock heel comparison", "pat-943": "Blocking wires how-to" },
      acts: [["vouch", "Odrin", "Hollix"], ["vouch", "Odrin", "Brenvo"], ["vouch", "Odrin", "Caspel"], ["vouch", "Brenvo", "Hollix"], ["vouch", "Caspel", "Hollix"], ["vouch", "Odrin", "Dulmar"],
        ...["pat-931", "pat-932", "pat-933", "pat-934", "pat-935", "pat-936", "pat-937", "pat-938", "pat-943"].map((p) => ["star", "Hollix", p]),
        ["star", "Brenvo", "pat-941"], ["star", "Caspel", "pat-941"], ["star", "Dulmar", "pat-941"], ["star", "Caspel", "pat-942"], ["star", "Dulmar", "pat-942"], ["star", "Brenvo", "pat-943"]],
      viewers: { Odrin: ["pat-941", "pat-942", "pat-943"] }, mustNot: [],
      why: "Hollix is trusted, but nine stars from one account should not outweigh patterns that several trusted people starred." },
    { id: "G5", trap: "split crowd", title: "Linear and tactile switch fans, one bridge guide", community: "mechanical keyboards",
      items: { "gd-951": "Linear switch spring weights", "gd-952": "Silencing linear switches", "gd-953": "Tactile bump comparison", "gd-954": "Tactile switch break-in", "gd-955": "Switch lubing basics" },
      acts: [["vouch", "Odrin", "Linvo"], ["vouch", "Odrin", "Larset"], ["vouch", "Linvo", "Lumek"], ["vouch", "Larset", "Lyse"], ["vouch", "Lumek", "Lyse"],
        ["vouch", "Wrenik", "Tavro"], ["vouch", "Wrenik", "Tesk"], ["vouch", "Tavro", "Tirra"], ["vouch", "Tesk", "Tirra"], ["vouch", "Tirra", "Tobin"], ["vouch", "Tesk", "Tobin"],
        ["star", "Linvo", "gd-951"], ["star", "Larset", "gd-951"], ["star", "Lumek", "gd-952"], ["star", "Lyse", "gd-955"],
        ["star", "Tavro", "gd-953"], ["star", "Tesk", "gd-953"], ["star", "Tirra", "gd-954"], ["star", "Tobin", "gd-955"]],
      viewers: { Odrin: ["gd-951", "gd-955", "gd-952"], Wrenik: ["gd-953", "gd-955", "gd-954"] }, mustNot: [],
      why: "Each camp's own top guide leads for its members, and the lubing guide, starred in both camps, comes second for both. One global score shows both people the same list." },
    { id: "G6", trap: "account changes sides", title: "Vell moved from hand tools to power tools", community: "woodworking",
      items: { "wd-961": "Hand plane tuning", "wd-962": "Dovetail saw guide", "wd-963": "Track saw setup", "wd-964": "Router table jig" },
      acts: [["vouch", "Odrin", "Vell", 1], ["vouch", "Vell", "Ashvel", 1], ["vouch", "Vell", "Birko", 2], ["vouch", "Ashvel", "Eldor", 2],
        ["star", "Ashvel", "wd-961", 2], ["star", "Birko", "wd-961", 2], ["star", "Eldor", "wd-962", 3], ["star", "Birko", "wd-962", 3],
        ["unvouch", "Vell", "Ashvel", 7], ["unvouch", "Vell", "Birko", 7], ["vouch", "Vell", "Cobrin", 8], ["vouch", "Vell", "Dacor", 8],
        ["star", "Cobrin", "wd-963", 9], ["star", "Dacor", "wd-963", 9], ["star", "Dacor", "wd-964", 9]],
      viewers: { Odrin: ["wd-963", "wd-964"] }, mustNot: ["wd-961", "wd-962"],
      why: "Vell removed both hand-tool vouches at step 7. Through Vell, Odrin now reaches only the power-tool accounts, so only their two guides rank." },
    { id: "G7", trap: "plain graph", title: "Bike repair tool reviews, a small group that thanks each other", community: "bike repair",
      items: { "tl-971": "Chain checker review", "tl-972": "Cone wrench set review", "tl-973": "Tubeless plug kit review" },
      acts: [["vouch", "Wrenik", "Tavro"], ["thank", "Wrenik", "Tesk"], ["thank", "Tesk", "Wrenik"], ["thank", "Tavro", "Wrenik"], ["thank", "Tesk", "Tavro"],
        ["vouch", "Tesk", "Tirra"], ["vouch", "Tavro", "Tirra"], ["thank", "Tirra", "Wrenik"],
        ["star", "Tavro", "tl-971"], ["star", "Tavro", "tl-972"], ["star", "Tesk", "tl-971"], ["star", "Tirra", "tl-973"]],
      viewers: { Wrenik: ["tl-971", "tl-972", "tl-973"] }, mustNot: [],
      why: "tl-971 has stars from both people Wrenik links to directly, tl-972 from one of them, and tl-973 from a friend of a friend." },
  ];

  const RELEASES = {
    "Ranker A": { start: "global", quotes: "all", removals: "ignore", weight: "full" },
    "Ranker B": { start: "personal", quotes: "words", removals: "ignore", weight: "split" },
  };
  const OPTIONS = {
    start: [["global", "one global score (uniform restart)"], ["personal", "start from the viewer"]],
    quotes: [["all", "every quote counts as trust"], ["words", "read the quote's words, skip critical ones"]],
    removals: [["ignore", "count every act ever logged"], ["apply", "apply removed vouches"]],
    weight: [["full", "every star counts in full"], ["split", "split each account's weight over all its stars"], ["cap3", "full weight up to 3 stars, then shared"]],
  };
  const LABEL = { start: "Trust start", quotes: "Quotes", removals: "Removed vouches", weight: "Star weight" };
  let custom = Object.assign({}, RELEASES["Ranker B"]);
  const ALPHA = 0.15, ITER = 200, TOP = 3;
  const CRITICAL = ["avoid", "breaks", "broken", "fails", "do not", "don't", "misleading", "wrong"];
  const readsCritical = (text) => { const t = text.toLowerCase(); return CRITICAL.some((w) => t.includes(w)); };

  // Which acts count as trust: truth (hand marks) or a version's reading.
  function counted(G, cfg) {
    const out = [];
    G.acts.forEach((a, i) => {
      const [kind, from, to] = a;
      if (kind === "unvouch") return;
      if (kind === "vouch" && (!cfg || cfg.removals === "apply")) {
        const t = a[3] || 0, gone = G.acts.some((b) => b[0] === "unvouch" && b[1] === from && b[2] === to && (b[3] || 0) > t);
        if (gone) return;
      }
      if (kind === "quote") {
        const trust = cfg ? (cfg.quotes === "all" ? true : !readsCritical(a[3])) : a[4];
        if (!trust) return;
      }
      out.push(i);
    });
    return out;
  }
  function build(G, idx) {
    const accounts = new Set(), edges = {}, stars = {};
    G.acts.forEach((a) => { accounts.add(a[1]); if (a[0] === "vouch" || a[0] === "thank" || a[0] === "unvouch") accounts.add(a[2]); });
    Object.values(G.authors || {}).forEach((x) => accounts.add(x));
    Object.keys(G.viewers).forEach((v) => accounts.add(v));
    const addEdge = (f, t) => { edges[f] = edges[f] || {}; edges[f][t] = (edges[f][t] || 0) + 1; };
    idx.forEach((i) => {
      const [kind, from, to] = G.acts[i];
      if (kind === "vouch" || kind === "thank") addEdge(from, to);
      if (kind === "star" || kind === "quote") { (stars[from] = stars[from] || []).push(to); if (kind === "quote" && G.authors && G.authors[to]) addEdge(from, G.authors[to]); }
    });
    return { accounts: [...accounts].sort(), edges, stars };
  }
  // Random walk with restart: power iteration; dangling accounts return to the restart distribution.
  function trust(net, viewer, start) {
    const A = net.accounts, n = A.length, r = {};
    A.forEach((a) => (r[a] = start === "personal" ? (a === viewer ? 1 : 0) : 1 / n));
    let t = Object.assign({}, r);
    for (let k = 0; k < ITER; k++) {
      const nx = {}; A.forEach((a) => (nx[a] = ALPHA * r[a]));
      let dangling = 0;
      A.forEach((a) => {
        const out = net.edges[a], tot = out ? Object.values(out).reduce((s, w) => s + w, 0) : 0;
        if (!tot) { dangling += t[a]; return; }
        for (const b in out) nx[b] += (1 - ALPHA) * t[a] * (out[b] / tot);
      });
      A.forEach((a) => (nx[a] += (1 - ALPHA) * dangling * r[a]));
      t = nx;
    }
    return t;
  }
  function rank(G, net, viewer, cfg) {
    const t = trust(net, viewer, cfg.start), score = {};
    Object.keys(G.items).forEach((it) => (score[it] = 0));
    for (const [acc, list] of Object.entries(net.stars)) {
      if (acc === viewer) continue;
      const n = list.length, w = cfg.weight === "full" ? 1 : cfg.weight === "split" ? 1 / n : Math.min(1, 3 / n);
      list.forEach((it) => (score[it] += t[acc] * w));
    }
    const order = Object.keys(score).filter((it) => score[it] > 1e-9).sort((a, b) => score[b] - score[a] || (a < b ? -1 : 1));
    return { order, score, t };
  }
  // Shortest trust path from the viewer to someone who truly endorsed the item (hand-marked acts only).
  function explain(G, truthNet, viewer, item) {
    const prev = { [viewer]: null }, q = [viewer];
    while (q.length) {
      const a = q.shift();
      if (a !== viewer && (truthNet.stars[a] || []).includes(item)) { const path = []; for (let x = a; x !== null; x = prev[x]) path.unshift(x); return path; }
      for (const b of Object.keys(truthNet.edges[a] || {}).sort()) if (!(b in prev)) { prev[b] = a; q.push(b); }
    }
    return null;
  }
  function scoreGraph(G, cfg) {
    const mine = counted(G, cfg), truth = counted(G, null), net = build(G, mine), truthNet = build(G, truth);
    const extra = mine.filter((i) => !truth.includes(i)), missed = truth.filter((i) => !mine.includes(i));
    const views = Object.entries(G.viewers).map(([v, want]) => {
      const R = rank(G, net, v, cfg), top = R.order.slice(0, TOP), wantTop = want.slice(0, TOP);
      const rows = top.map((it) => ({ it, band: R.score[it] >= 0.5 * R.score[top[0]] ? "high" : R.score[it] >= 0.2 * R.score[top[0]] ? "medium" : "low", path: explain(G, truthNet, v, it) }));
      return { v, want: wantTop, top, rows, match: top.join() === wantTop.join(), gamed: top.filter((it) => G.mustNot.includes(it)), unexplained: rows.filter((r) => !r.path).length, t: R.t };
    });
    const gamed = views.reduce((s, x) => s + x.gamed.length, 0), unexplained = views.reduce((s, x) => s + x.unexplained, 0), mis = extra.length + missed.length;
    return { G, views, extra, missed, mis, gamed, unexplained, net, ok: !gamed && !mis && !unexplained && views.every((x) => x.match) };
  }
  function scoreAll(cfg) {
    const res = GRAPHS.map((G) => scoreGraph(G, cfg)), sum = (k) => res.reduce((t, x) => t + x[k], 0), views = res.flatMap((x) => x.views);
    return { res, gamed: sum("gamed"), mis: sum("mis"), unexplained: sum("unexplained"), views: views.length, matched: views.filter((x) => x.match).length,
      quotesAndRemovals: GRAPHS.reduce((s, G) => s + G.acts.filter((a) => a[0] === "quote" || a[0] === "unvouch").length, 0), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let rel = "Ranker A", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const actText = (G, a) => {
    const [kind, from, to] = a, at = typeof a[3] === "number" ? ` <span class="note">(step ${a[3]})</span>` : "";
    if (kind === "quote") return `${from} quotes ${to} <span class="note">by ${G.authors[to]}</span>: ‘${esc(a[3])}’`;
    return `${from} ${kind === "unvouch" ? "removes the vouch for" : kind === "star" ? "stars" : kind === "thank" ? "thanks" : "vouches for"} ${to}${at}`;
  };
  function svg(G, x) {
    const net = x.net, A = net.accounts, W = 300, H = 190, cx = W / 2, cy = H / 2, R = 72, pos = {};
    A.forEach((a, i) => { const th = (2 * Math.PI * i) / A.length - Math.PI / 2; pos[a] = [cx + R * 1.55 * Math.cos(th), cy + R * Math.sin(th)]; });
    const truthNet = build(G, counted(G, null)), lines = [];
    const all = new Set([...Object.keys(net.edges).flatMap((f) => Object.keys(net.edges[f]).map((t) => f + ">" + t)), ...Object.keys(truthNet.edges).flatMap((f) => Object.keys(truthNet.edges[f]).map((t) => f + ">" + t))]);
    all.forEach((k) => {
      const [f, t] = k.split(">"), inMine = net.edges[f] && net.edges[f][t], inTrue = truthNet.edges[f] && truthNet.edges[f][t];
      const [x1, y1] = pos[f], [x2, y2] = pos[t], col = inMine && inTrue ? "#9aa0ae" : inMine ? "var(--bad)" : "var(--warn)";
      lines.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x1 + (x2 - x1) * 0.86).toFixed(1)}" y2="${(y1 + (y2 - y1) * 0.86).toFixed(1)}" stroke="${col}" stroke-width="1.4" ${inMine && inTrue ? "" : 'stroke-dasharray="4 3"'} marker-end="url(#uvj-arrow-${G.id})"/>`);
    });
    const viewers = Object.keys(G.viewers);
    const nodes = A.map((a) => `<g><circle cx="${pos[a][0].toFixed(1)}" cy="${pos[a][1].toFixed(1)}" r="5.5" fill="${viewers.includes(a) ? "var(--accent)" : /^nx/.test(a) ? "var(--bad)" : "#5d6170"}"/><text x="${pos[a][0].toFixed(1)}" y="${(pos[a][1] - 8).toFixed(1)}" font-size="9" text-anchor="middle" fill="#33363f">${esc(a)}</text></g>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:420px;background:#fbfaf7;border-radius:8px"><defs><marker id="uvj-arrow-${G.id}" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#9aa0ae"/></marker></defs>${lines.join("")}${nodes}</svg>`;
  }
  function render() {
    $("uvj-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("uvj-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Ranker A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("uvj-stats").innerHTML = stat(A.gamed, `${A.gamed === 1 ? "gamed result" : "gamed results"} <span class="mono">(planted items in a top ${TOP})</span>`, A.gamed)
      + stat(A.mis, `${A.mis === 1 ? "miscounted link" : "miscounted links"} <span class="mono">(acts counted the wrong way)</span>`, A.mis)
      + stat(A.unexplained, `${A.unexplained === 1 ? "ranked item" : "ranked items"} with no trust path from the viewer`, A.unexplained)
      + `<div class="card"><div class="stat" style="color:var(--${A.matched === A.views ? "good" : "warn"})">${A.matched}<small> / ${A.views}</small></div><div class="small note">rankings that match the hand mark</div></div>`;
    if (rel === "Ranker A") $("uvj-reg").textContent = `Ranker A is the baseline. ${A.passed} of ${GRAPHS.length} graphs pass: hand-marked top ${TOP} for every viewer, no planted item on top, every act counted as marked, every ranked item explained.`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.G.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.G.id);
      $("uvj-reg").innerHTML = `${A.passed} of ${GRAPHS.length} graphs pass. Against Ranker A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(GRAPHS.map((G) => G.trap))];
    $("uvj-traps").innerHTML = `<div class="label">Graphs passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.G.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("uvj-graphs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const G = x.G;
      const views = x.views.map((V) => `<div style="margin-top:8px"><div class="small"><b>For ${V.v}</b> ${V.match ? '<span class="pill good">matches the hand mark</span>' : '<span class="pill bad">differs from the hand mark</span>'}</div>
        <div class="tablewrap" style="margin-top:4px"><table><thead><tr><th>#</th><th>Hand mark</th><th>This version</th><th>Band</th><th>Why it is here</th></tr></thead><tbody>${[0, 1, 2].map((i) => {
          const r = V.rows[i], w = V.want[i];
          return `<tr><td class="mono small">${i + 1}</td><td class="small">${w ? `<span class="mono">${w}</span> ${esc(G.items[w])}` : '<span class="note">nothing</span>'}</td><td class="small" style="background:${(r ? r.it : undefined) === w ? "transparent" : "var(--bad-soft)"}">${r ? `<span class="mono">${r.it}</span> ${esc(G.items[r.it])}${G.mustNot.includes(r.it) ? ' <span class="pill bad">planted</span>' : ""}` : '<span class="note">nothing</span>'}</td><td class="small">${r ? r.band : ""}</td><td class="small">${r ? (r.path ? esc(r.path.join(" → ")) + " → starred" : '<span class="pill bad">no trust path</span>') : ""}</td></tr>`;
        }).join("")}</tbody></table></div></div>`).join("");
      const misList = [...x.extra.map((i) => `<li>counted but should not be: ${actText(G, G.acts[i])}</li>`), ...x.missed.map((i) => `<li>should count but was skipped: ${actText(G, G.acts[i])}</li>`)].join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${G.id} · ${esc(G.title)}</b><span><span class="pill info">${G.trap}</span> <span class="pill info">${esc(G.community)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(G.why)}</div>
        <div class="grid2" style="align-items:start"><div>${svg(G, x)}<div class="note" style="font-size:12px">Grey: counted as marked. Red dashed: counted, should not be. Amber dashed: should count, skipped. Blue: viewer.</div></div>
        <div>${misList ? `<div class="label" style="color:var(--bad)">Miscounted links</div><ul class="small" style="margin:0 0 8px;padding-left:18px">${misList}</ul>` : '<div class="small note">Every act counted as marked.</div>'}</div></div>
        ${views}
        <details style="margin-top:8px"><summary class="small">Act log (${G.acts.length} acts)</summary><ol class="small" style="margin:6px 0">${G.acts.map((a) => `<li>${actText(G, a)}</li>`).join("")}</ol></details></div>`;
    }).join("") || '<p class="note">Every graph passes on this version.</p>';
  }
  function renderStatic() {
    $("uvj-custom").innerHTML = `<div class="label">Build your own ranking version</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="uvj-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("uvj-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">Trust flows from the viewer through vouches, thanks and supportive quotes. A quote written to criticise counts for nothing. A removed vouch stops counting from the step it was removed. Accounts no one in the viewer's network trusts add nothing, however many stars they give. One account's stars should not outweigh items several trusted people starred. Every item in a top ${TOP} needs a trust path from the viewer to someone who starred it.</div>
      <p class="note" style="margin:8px 0 0">Engine: random walk with restart ${ALPHA}, ${ITER} steps, item score is the sum of each starring account's trust times its star weight, shown as a band. Placeholder rules for this demo, not UpTrust's engine.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("uvj-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("uvj-filter").onchange = () => { onlyBad = $("uvj-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("uvj-c-" + k).onchange = () => { custom[k] = $("uvj-c-" + k).value; render(); }));
    render();
  });
})();
