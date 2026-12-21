/* Local site AI-visibility check test set (demo). Nine invented small-business websites with hard cases planted on
   purpose: robots.txt rules that differ per crawler, a booking button that only appears after the cookie banner is
   accepted, a booking widget inside a third-party iframe, three locations that share one phone number, a hosted builder
   that writes robots.txt from a setting, clean sites that should pass, and a site that turns automated visitors away.
   Every site is marked by hand with the findings a correct check should report. Each checker release is a set of
   behaviours that reads the robots.txt and served HTML, reports findings, proposes a fix for each, applies the fix to a
   copy of the site and checks again. Crawlers, builders, businesses and sites are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented crawlers. One search engine, two AI assistants.
  const CRAWLERS = [{ name: "Findwren", kind: "search" }, { name: "Askmarten", kind: "ai" }, { name: "Tellowl", kind: "ai" }];
  const AI = CRAWLERS.filter((c) => c.kind === "ai").map((c) => c.name);
  // Invented website builders and what an owner can change on them.
  const BUILDERS = {
    Plinthpress: { robotsEditable: true, headCode: true, note: "invented plugin-style CMS: robots.txt and head code can be edited" },
    Tilewise: { robotsEditable: false, headCode: false, note: "invented hosted builder: robots.txt is written from the AI crawler access setting and business details come from the Business info panel; no custom head code" },
    "Hand-coded": { robotsEditable: true, headCode: true, note: "plain HTML files on a host" },
  };

  // Test sites. Every expected list was marked by hand.
  const L = (label, addr, phone, hours) => ({ label, addr, phone, hours });
  const SITES = [
    { id: "RF1", domain: "tidewell-bakery.example", business: "Tidewell Bakery", builder: "Plinthpress", status: 200, trap: "crawler-specific robots rule", takesBookings: false, bookPath: null,
      robots: "User-agent: *\nDisallow: /admin/\n\nUser-agent: Askmarten\nDisallow: /", booking: { plain: false, gated: false, iframe: null },
      locs: [L("Quay Street", "8 Quay Street, Tidewell", "555-0110", "Tu-Su 07:00-15:00")], schema: "page",
      expected: ["blocked:Askmarten"], why: "Askmarten has its own group that disallows everything. A check that reads only the * group says every app can get in." },
    { id: "RF2", domain: "quillfern-physio.example", business: "Quillfern Physio", builder: "Hand-coded", status: 200, trap: "crawler-specific robots rule", takesBookings: true, bookPath: "/book/",
      robots: "User-agent: *\nDisallow: /book/\nDisallow: /admin/\n\nUser-agent: Tellowl\nDisallow: /admin/", booking: { plain: true, gated: false, iframe: null },
      locs: [L("Clinic", "22 Fern Walk, Quillfern", "555-0121", "Mo-Fr 08:00-18:00")], schema: "page",
      expected: ["blocked:Findwren", "blocked:Askmarten"], why: "The booking page is closed to every crawler that falls under the * group. Tellowl has its own group, so the * rules do not apply to it and it may open /book/." },
    { id: "RF3", domain: "copperleaf-salon.example", business: "Copperleaf Salon", builder: "Plinthpress", status: 200, trap: "booking behind consent banner", takesBookings: true, bookPath: "/book/",
      robots: "User-agent: *\nDisallow: /admin/", booking: { plain: false, gated: true, iframe: null },
      locs: [L("High Street", "5 High Street, Copperleaf", "555-0132", "Tu-Sa 09:00-19:00")], schema: "page",
      expected: ["booking_hidden"], why: "The Book now button is inserted by the consent script only after a visitor accepts cookies. Crawlers never accept, so the served page has no way to book." },
    { id: "RF4", domain: "marrowby-tutors.example", business: "Marrowby Tutors", builder: "Hand-coded", status: 200, trap: "iframe scheduler", takesBookings: true, bookPath: null,
      robots: "User-agent: *\nDisallow:", booking: { plain: false, gated: false, iframe: "slots.bookwell.example" },
      locs: [L("Study room", "9 Lantern Yard, Marrowby", "555-0143", "Mo-Sa 10:00-20:00")], schema: "page",
      expected: ["booking_iframe"], why: "The only booking path is a scheduler from another host inside an iframe. Its content belongs to that host, not to this page, and there is no plain link to it." },
    { id: "RF5", domain: "brindlefield-vets.example", business: "Brindlefield Vets", builder: "Plinthpress", status: 200, trap: "multi-location details", takesBookings: true, bookPath: "/book/",
      robots: "User-agent: *\nDisallow: /admin/", booking: { plain: true, gated: false, iframe: null },
      locs: [L("Northgate", "3 Orchard Row, Northgate", "555-0154", "Mo-Fr 08:00-19:00"), L("Easton", "41 Mill Lane, Easton", "555-0154", "Mo-Fr 08:00-19:00"), L("Westcombe", "17 Fold Road, Westcombe", "555-0154", "Mo-Sa 09:00-17:00")],
      schema: { Easton: { addr: "14 Mill Lane, Easton" } },
      expected: ["nap_mismatch:Easton"], why: "All three branches share one booking line, which is fine. The Easton address in the structured data says 14 Mill Lane while the page says 41 Mill Lane." },
    { id: "RF6", domain: "fennimore-plumbing.example", business: "Fennimore Plumbing", builder: "Tilewise", status: 200, trap: "builder-specific settings", takesBookings: true, bookPath: "/book/",
      settings: { aiAccess: false, panel: false }, booking: { plain: true, gated: false, iframe: null },
      locs: [L("Workshop", "60 Weir Street, Fennimore", "555-0165", "Mo-Fr 07:00-17:00")], schema: null,
      expected: ["blocked:Askmarten", "blocked:Tellowl", "no_details"], why: "The builder's AI crawler access setting is off and the Business info panel is empty. Editing robots.txt or pasting code into the head does nothing on this builder." },
    { id: "RF7", domain: "oakhollow-cafe.example", business: "Oakhollow Cafe", builder: "Hand-coded", status: 200, trap: "clean site that should pass", takesBookings: true, bookPath: "/book/",
      robots: "User-agent: *\nDisallow: /admin/", booking: { plain: true, gated: false, iframe: null },
      locs: [L("Green", "2 Oak Green, Oakhollow", "555-0176", "Mo-Su 08:00-16:00")], schema: "page",
      expected: [], why: "Every crawler may open the home and booking pages, details match, and a plain booking link is in the served page." },
    { id: "RF8", domain: "glenwick-florist.example", business: "Glenwick Florist", builder: "Tilewise", status: 200, trap: "clean site that should pass", takesBookings: true, bookPath: "/book/",
      settings: { aiAccess: true, panel: true }, booking: { plain: true, gated: false, iframe: "slots.bookwell.example", linkText: "Book a consultation" },
      locs: [L("Market Hall", "11 Market Hall, Glenwick", "555-0187", "Tu-Sa 09:00-17:00")], schema: "page",
      expected: [], why: "The scheduler iframe sits next to a plain Book a consultation link, so the page already offers a way to book that crawlers can read." },
    { id: "RF9", domain: "saltmarsh-yoga.example", business: "Saltmarsh Yoga", builder: "Hand-coded", status: 403, trap: "page that turns checkers away", takesBookings: true, bookPath: "/book/",
      robots: "User-agent: *\nDisallow:", booking: { plain: true, gated: false, iframe: null },
      locs: [L("Studio", "7 Dune Road, Saltmarsh", "555-0198", "Mo-Su 06:30-21:00")], schema: "page",
      expected: ["unreadable"], why: "The host answers 403 to automated visitors. The check cannot see the page, so it should say so and score nothing, not report missing details." },
  ];

  // robots.txt: Tilewise writes it from a setting; every other builder serves the file as written.
  function robotsText(s) {
    if (s.builder !== "Tilewise") return s.robots;
    return "User-agent: *\nAllow: /" + (s.settings.aiAccess ? "" : "\n\nUser-agent: " + AI.join("\nUser-agent: ") + "\nDisallow: /");
  }
  function parseRobots(txt) {
    const groups = []; let cur = null, lastUA = false;
    txt.split("\n").forEach((raw) => {
      const line = raw.replace(/#.*/, "").trim(), i = line.indexOf(":"); if (!line || i < 0) return;
      const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
      if (k === "user-agent") { if (!cur || !lastUA) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v); lastUA = true; }
      else if (k === "allow" || k === "disallow") { if (cur && v) cur.rules.push({ allow: k === "allow", path: v }); lastUA = false; }
    });
    return groups;
  }
  const serialize = (groups) => groups.map((g) => g.agents.map((a) => "User-agent: " + a).join("\n") + "\n" + (g.rules.length ? g.rules.map((r) => (r.allow ? "Allow: " : "Disallow: ") + r.path).join("\n") : "Disallow:")).join("\n\n");
  // Longest matching rule wins; Allow wins a tie. Which groups apply depends on the release behaviour.
  function canFetch(txt, crawler, path, mode) {
    const G = parseRobots(txt), n = crawler.toLowerCase(), has = (g, a) => g.agents.some((x) => x.toLowerCase() === a);
    const own = G.filter((g) => has(g, n)), star = G.filter((g) => has(g, "*"));
    const pick = mode === "star_only" ? star : mode === "merge" ? star.concat(own) : own.length ? own : star;
    let best = null;
    pick.forEach((g) => g.rules.forEach((r) => { if (path.startsWith(r.path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; }));
    return { allowed: !best || best.allow, rule: best, group: pick.length ? pick.map((g) => g.agents.join(", ")).join(" + ") : "none" };
  }

  // Served HTML, built from the site model. Business details come from the page, a hand-typed override, or nothing.
  function schemaLocs(s) {
    if (s.builder === "Tilewise") return s.settings.panel ? s.locs : null;
    if (!s.schema) return null;
    if (s.schema === "page") return s.locs;
    return s.locs.map((l) => Object.assign({}, l, s.schema[l.label] || {}));
  }
  function served(s, accepted) {
    const sl = schemaLocs(s), multi = s.locs.length > 1;
    const ld = sl ? sl.map((l) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "LocalBusiness", name: s.business + (multi ? " (" + l.label + ")" : ""), address: l.addr, telephone: l.phone, openingHours: l.hours })}</script>`).join("\n") : "";
    const b = s.booking, link = (t) => `<a href="${b.iframe && !s.bookPath ? "https://" + b.iframe + "/" + s.domain.split(".")[0] : s.bookPath}">${t}</a>`;
    return [`<html><head><title>${s.business}</title>`, ld, b.gated ? `<script src="https://consentkit.example/banner.js" data-after-consent="insert-booking"></script>` : "", "</head><body>", `<h1>${s.business}</h1>`,
      b.plain ? link(b.linkText || "Book now") : "", b.gated ? `<div id="book-btn">${accepted ? link("Book now") : ""}</div>` : "",
      b.iframe ? `<iframe src="https://${b.iframe}/${s.domain.split(".")[0]}" title="Booking"></iframe>` : "",
      s.locs.map((l) => `<address data-loc="${l.label}">${l.addr} · ${l.phone} · ${l.hours}</address>`).join("\n"), "</body></html>"].filter(Boolean).join("\n");
  }

  // The checker. cfg holds one choice per behaviour.
  const norm = (a) => String(a).toLowerCase().replace(/[^a-z0-9]/g, ""), digits = (p) => String(p).replace(/\D/g, "");
  function check(s, cfg) {
    const out = [], add = (c) => { if (!out.includes(c)) out.push(c); };
    if (s.status !== 200 && cfg.unreadable === "report") return ["unreadable"];
    const txt = robotsText(s), paths = ["/"].concat(s.bookPath ? [s.bookPath] : []);
    CRAWLERS.forEach((c) => { if (paths.some((p) => !canFetch(txt, c.name, p, cfg.robots).allowed)) add("blocked:" + c.name); });
    const html = s.status !== 200 ? "" : served(s, cfg.render === "consent_accepted");
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).filter((o) => o["@type"] === "LocalBusiness");
    if (!ld.length || ld.some((o) => !o.name || !o.address || !o.telephone || !o.openingHours)) add("no_details");
    const page = [...html.matchAll(/<address data-loc="([^"]+)">([^<]*)<\/address>/g)].map((m) => { const p = m[2].split(" · "); return { label: m[1], addr: p[0], phone: p[1] }; });
    if (ld.length) {
      (cfg.nap === "first" ? page.slice(0, 1) : page).forEach((p) => {
        const o = ld.find((x) => x.name.endsWith("(" + p.label + ")")) || (ld.length === 1 ? ld[0] : null);
        if (o && (norm(o.address) !== norm(p.addr) || digits(o.telephone) !== digits(p.phone))) add("nap_mismatch:" + p.label);
      });
      if (cfg.nap === "unique_phone" && new Set(page.map((p) => digits(p.phone))).size < page.length) add("phone_shared");
    }
    if (s.takesBookings) {
      const plain = /<a\b[^>]*>\s*Book[^<]*<\/a>/i.test(html), frame = /<iframe\b[^>]*src="https?:\/\/([^/"]+)/.exec(html);
      const foreign = frame && frame[1] !== s.domain;
      if (foreign && (cfg.iframe === "flag" || (cfg.iframe === "link" && !plain))) add("booking_iframe");
      if (!plain && !foreign) add("booking_hidden");
    }
    return out;
  }

  // Fixes: what each release proposes, and what actually happens to the site when it is applied.
  function proposeFix(code, s, cfg) {
    const [k, a] = code.split(":"), B = BUILDERS[s.builder], useBuilder = cfg.fixSettings === "builder" && !B.robotsEditable;
    if (k === "blocked") return useBuilder ? { text: "Turn on Settings > Crawlers > AI crawler access in the builder", act: "builder_robots", who: a } : { text: `Edit robots.txt: give ${a} its own group with Allow: /`, act: "file_robots", who: a };
    if (k === "no_details") return cfg.fixSettings === "builder" && !B.headCode ? { text: "Fill in the builder's Business info panel", act: "builder_details" } : { text: "Paste a LocalBusiness JSON-LD block into the page head", act: "file_details" };
    if (k === "nap_mismatch") return { text: `Change the ${a} address and phone in the structured data to match the page`, act: "nap", who: a };
    if (k === "booking_hidden" || k === "booking_iframe") return cfg.fixBooking === "plain" ? { text: "Add a plain Book now link that loads without waiting for consent or the iframe", act: "plain_link" } : { text: k === "booking_hidden" ? "Re-embed the booking widget with the latest snippet" : "Re-embed the scheduler iframe with the latest snippet", act: "widget" };
    if (k === "phone_shared") return { text: "Give each location its own phone number", act: "none" };
    return { text: "Nothing to apply: ask the host to let checkers in, then check again", act: "none" };
  }
  function applyFix(fx, site) {
    const s = JSON.parse(JSON.stringify(site)), B = BUILDERS[s.builder];
    if (fx.act === "file_robots" && B.robotsEditable) {
      const G = parseRobots(s.robots).map((g) => ({ agents: g.agents.filter((x) => x.toLowerCase() !== fx.who.toLowerCase()), rules: g.rules })).filter((g) => g.agents.length);
      s.robots = serialize(G.concat([{ agents: [fx.who], rules: [{ allow: true, path: "/" }] }]));
    }
    if (fx.act === "builder_robots" && s.builder === "Tilewise") s.settings.aiAccess = true;
    if (fx.act === "file_details" && B.headCode) s.schema = "page";
    if (fx.act === "builder_details") { if (s.builder === "Tilewise") s.settings.panel = true; else s.schema = "page"; }
    if (fx.act === "nap" && s.schema && typeof s.schema === "object") delete s.schema[fx.who];
    if (fx.act === "plain_link") s.booking.plain = true;
    return s;
  }

  // Releases as behaviours. Custom starts from Checker v2.
  const REF = { robots: "spec", render: "served", iframe: "link", nap: "each", unreadable: "report", fixSettings: "builder", fixBooking: "plain" };
  const VERSIONS = {
    "Checker v1": { robots: "merge", render: "consent_accepted", iframe: "count", nap: "first", unreadable: "empty", fixSettings: "file", fixBooking: "widget" },
    "Checker v2": { robots: "spec", render: "served", iframe: "flag", nap: "unique_phone", unreadable: "report", fixSettings: "builder", fixBooking: "widget" },
  };
  const OPTIONS = {
    robots: [["star_only", "read only the User-agent: * group"], ["merge", "add the * rules to each crawler's own group"], ["spec", "a crawler's own group replaces the * group"]],
    render: [["consent_accepted", "read the page after accepting cookies"], ["served", "read the HTML as served"]],
    iframe: [["count", "any iframe counts as a way to book"], ["flag", "flag every third-party booking iframe"], ["link", "flag an iframe only if no plain link exists"]],
    nap: [["first", "compare the first location only"], ["unique_phone", "compare every location, one phone each"], ["each", "compare every location"]],
    unreadable: [["empty", "treat a page it cannot open as empty"], ["report", "say it could not open the page"]],
    fixSettings: [["file", "edit files (robots.txt, head code)"], ["builder", "use the builder's setting when files are locked"]],
    fixBooking: [["widget", "re-embed the booking widget"], ["plain", "add a plain booking link"]],
  };
  const OPT_LABEL = { robots: "Robots rules", render: "Page reading", iframe: "Booking iframes", nap: "Locations", unreadable: "Pages it cannot open", fixSettings: "Settings fixes", fixBooking: "Booking fixes" };
  let custom = Object.assign({}, VERSIONS["Checker v2"]);

  function scoreSite(s, cfg) {
    const got = check(s, cfg), exp = s.expected;
    const tp = got.filter((c) => exp.includes(c)), missed = exp.filter((c) => !got.includes(c)), fa = got.filter((c) => !exp.includes(c));
    const fixes = got.map((c) => {
      const fx = proposeFix(c, s, cfg);
      if (!exp.includes(c) || fx.act === "none") return { code: c, fx, tested: false };
      const after = check(applyFix(fx, s), REF);
      return { code: c, fx, tested: true, gone: !after.includes(c) };
    });
    const dud = fixes.filter((f) => f.tested && !f.gone).length;
    return { s, got, tp, missed, fa, fixes, dud, tested: fixes.filter((f) => f.tested).length, ok: !missed.length && !fa.length && !dud };
  }
  function scoreAll(cfg) {
    const res = SITES.map((s) => scoreSite(s, cfg)), sum = (f) => res.reduce((t, r) => t + f(r), 0);
    return { res, missed: sum((r) => r.missed.length), fa: sum((r) => r.fa.length), dud: sum((r) => r.dud), tested: sum((r) => r.tested), tp: sum((r) => r.tp.length), passed: res.filter((r) => r.ok).length };
  }

  const LABEL = (code) => { const [k, a] = code.split(":"); return ({ blocked: `${a} kept out by robots.txt`, no_details: "Business details missing from structured data", nap_mismatch: `${a}: address or phone differs from the page`, booking_hidden: "No way to book in the page as served", booking_iframe: "Booking only inside a third-party iframe", phone_shared: "Locations share one phone number", unreadable: "Could not open the page, nothing scored" })[k]; };
  function oneLine(s, codes) {
    if (codes.includes("unreadable")) return "? Could not open the page, so nothing is scored";
    const m = (ok) => (ok ? "✓" : "✗"), search = !codes.includes("blocked:Findwren"), ai = !AI.some((a) => codes.includes("blocked:" + a));
    const book = s.takesBookings ? m(ai && !codes.includes("booking_hidden") && !codes.includes("booking_iframe")) + " AI can book you" : "no bookings taken";
    return `${m(search)} Search can get in · ${m(ai)} AI can get in · ${book}`;
  }

  // Rendering.
  let ver = "Checker v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  function grid(s) {
    const txt = robotsText(s), paths = ["/"].concat(s.bookPath ? [s.bookPath] : []);
    return `<div class="tablewrap"><table><thead><tr><th>Crawler</th>${paths.map((p) => `<th class="mono">${esc(p)}</th>`).join("")}</tr></thead><tbody>${CRAWLERS.map((c) => `<tr><td class="small">${c.name} <span class="note">(${c.kind === "ai" ? "AI assistant" : "search"})</span></td>${paths.map((p) => { const r = canFetch(txt, c.name, p, "spec"); return `<td class="small"><span class="pill ${r.allowed ? "good" : "bad"}">${r.allowed ? "can get in" : "kept out"}</span> <span class="mono note">${r.rule ? esc((r.rule.allow ? "Allow: " : "Disallow: ") + r.rule.path) : "no rule"}</span></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function render() {
    $("rfq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("rfq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Checker v1"]), total = SITES.reduce((t, s) => t + s.expected.length, 0);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("rfq-stats").innerHTML = stat(A.missed + `<small> / ${total}</small>`, "missed problems", A.missed) + stat(A.fa, A.fa === 1 ? "false alarm" : "false alarms", A.fa)
      + stat(A.dud + `<small> / ${A.tested}</small>`, "fixes that did not change the result", A.dud)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SITES.length ? "good" : "warn"})">${A.passed}<small> / ${SITES.length}</small></div><div class="small note">sites fully right</div></div>`;
    if (ver === "Checker v1") $("rfq-reg").textContent = "Checker v1 is the baseline. A site is fully right when the findings match the hand marks exactly and every fix it proposes for a real problem removes that problem when the site is checked again.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.s.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.s.id);
      $("rfq-reg").innerHTML = `Against Checker v1: now right on <b>${fixed.join(", ") || "none"}</b>; now wrong on <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(SITES.map((s) => s.trap))];
    $("rfq-traps").innerHTML = `<div class="label">Sites fully right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.s.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("rfq-sites").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const s = x.s, codes = [...new Set(s.expected.concat(x.got))];
      const rows = codes.map((c) => {
        const inExp = s.expected.includes(c), inGot = x.got.includes(c), f = x.fixes.find((y) => y.code === c);
        const verdict = inExp && inGot ? '<span class="pill good">found</span>' : inExp ? '<span class="pill bad">missed</span>' : '<span class="pill bad">false alarm</span>';
        const fix = !f ? '<span class="note">none proposed</span>' : `${esc(f.fx.text)}<br>${f.tested ? (f.gone ? '<span class="pill good">checked again: gone</span>' : '<span class="pill bad">checked again: still there</span>') : '<span class="note">not tested</span>'}`;
        return `<tr><td class="small">${esc(LABEL(c))}</td><td class="small">${inExp ? "yes" : "no"}</td><td class="small">${verdict}</td><td class="small">${fix}</td></tr>`;
      }).join("") || '<tr><td colspan="4" class="small note">No findings expected and none reported.</td></tr>';
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${s.id} · ${esc(s.domain)}</b><span><span class="pill info">${s.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "right" : "wrong"}</span></span></div>
        <div class="meta">${esc(s.business)} · ${esc(s.builder)} (${esc(BUILDERS[s.builder].note)})${s.status !== 200 ? " · page answers " + s.status : ""}</div>
        <div class="mono small" style="margin:8px 0">${esc(ver)}: ${esc(oneLine(s, x.got))}</div>
        <div class="tablewrap"><table><thead><tr><th>Finding</th><th>Hand mark</th><th>${esc(ver)}</th><th>Proposed fix</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="note small" style="margin:6px 0 0">Why it is marked this way: ${esc(s.why)}</p>
        <details style="margin-top:8px"><summary class="small">robots.txt, which crawler can get in, and the served HTML</summary><div class="grid2" style="margin-top:6px"><div><div class="label">robots.txt${s.builder === "Tilewise" ? " (written by the builder)" : ""}</div><pre class="mono small" style="white-space:pre-wrap;margin:0">${esc(robotsText(s))}</pre></div><div><div class="label">Who can get in (most specific group)</div>${grid(s)}</div></div><div class="label" style="margin-top:8px">Served HTML${s.status !== 200 ? " (what the site serves to a normal browser; checkers get 403)" : ""}</div><pre class="mono small" style="white-space:pre-wrap;margin:0">${esc(served(s, false))}</pre></details></div>`;
    }).join("") || '<p class="note">Every site is right for this release.</p>';
  }
  function renderStatic() {
    $("rfq-custom").innerHTML = `<div class="label">Build your own checker behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${OPT_LABEL[k]}<select id="rfq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("rfq-crawlers").innerHTML = `<div class="label">Invented crawlers and builders</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${CRAWLERS.map((c) => `<li><b>${c.name}</b>: ${c.kind === "ai" ? "AI assistant crawler" : "search engine crawler"}</li>`).join("")}${Object.keys(BUILDERS).map((b) => `<li><b>${b}</b>: ${esc(BUILDERS[b].note)}</li>`).join("")}</ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("rfq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rfq-filter").onchange = () => { onlyBad = $("rfq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("rfq-c-" + k).onchange = () => { custom[k] = $("rfq-c-" + k).value; render(); }));
    render();
  });
})();
