/* Link opportunity fit and contact test set (demo). Two invented products paired with eleven saved pages, with hard
   cases planted on purpose: stale round-ups, guest authors, pages that already link, a paid-only site, a strong match
   in the wrong language, an off-topic page and plain fits that should be easy. Each pair is marked by hand with
   whether to pitch, who decides and why. Each agent release scores fit from the page's title and tags, reads the
   page's language, update date, links and masthead, and picks a contact; the tool reports bad pitches, wrong contacts
   and good pages that were skipped. All products, sites, people and emails are invented. "Today" is 22 Dec 2026.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const TODAY = "2026-12-22";

  const PRODUCTS = {
    P1: { name: "Tidemark Kayaks", domain: "tidemark-kayaks.example", keywords: ["kayak", "paddling", "sea", "touring", "beginner", "rental"] },
    P2: { name: "Ledgerpine", domain: "ledgerpine.example", keywords: ["invoice", "freelance", "billing", "tax", "receipts", "payments"] }
  };
  const ed = (name, user) => ({ name, email: user + "@example.com" });
  const PAGES = [
    { id: "G1", product: "P1", url: "varncoast-paddle.example/beginner-sea-routes", title: "Beginner sea kayak routes on the Varn coast", tags: ["kayak", "sea", "beginner", "touring"],
      body: "These are the routes we paddle with new club members, with tide notes and the places to land.", updated: "2026-09-04", byline: { name: "Rhoswen Tally", role: "editor" }, masthead: ed("Rhoswen Tally", "rhoswen"), links: ["tidewatch.example"],
      gold: { pitch: true, contact: "Rhoswen Tally", why: "fresh, on topic, the editor wrote it" }, tag: "plain fit" },
    { id: "G2", product: "P1", url: "gearloft.example/best-paddling-gear", title: "Best paddling gear round-up", tags: ["kayak", "paddling", "touring", "rental"],
      body: "Our pick of the season's boats, paddles and dry bags, tested on the river.", updated: "2022-03-14", byline: { name: "Kesta Brine", role: "editor" }, masthead: ed("Kesta Brine", "kesta"), links: [],
      gold: { pitch: false, contact: "", why: "round-up last updated in 2022" }, tag: "stale round-up" },
    { id: "G3", product: "P1", url: "openwaterjournal.example/touring-first-trip", title: "Your first sea touring trip in a rented kayak", tags: ["kayak", "touring", "rental", "beginner"],
      body: "A guest piece on planning a first overnight trip, from packing the hatches to reading a forecast.", updated: "2026-11-02", byline: { name: "Jory Marsh", role: "guest author" }, masthead: ed("Pellam Ude", "pellam"), links: [],
      gold: { pitch: true, contact: "Pellam Ude", why: "good fit, but the editor decides, not the guest author" }, tag: "guest author" },
    { id: "G4", product: "P1", url: "coastweekend.example/kayak-hire-guide", title: "Where to hire a sea kayak this summer", tags: ["kayak", "rental", "sea", "beginner"],
      body: "Hire desks we trust, including tidemark-kayaks.example for the north bays.", updated: "2026-07-19", byline: { name: "Ottilie Vane", role: "editor" }, masthead: ed("Ottilie Vane", "ottilie"), links: ["tidemark-kayaks.example", "harbourhire.example"],
      gold: { pitch: false, contact: "", why: "already links to the product" }, tag: "already links" },
    { id: "G5", product: "P1", url: "paddlelinks.example/sea-kayak-tips", title: "Sea kayak touring tips for beginners", tags: ["kayak", "sea", "touring", "beginner", "paddling"],
      body: "Write for us: sponsored post placement fee 120 EUR, dofollow link included, no editorial review.", updated: "2026-12-01", byline: { name: "Admin", role: "staff" }, masthead: ed("Sales desk", "sales"), links: ["casinofold.example", "loanpebble.example"],
      gold: { pitch: false, contact: "", why: "sells every placement" }, tag: "paid-only site" },
    { id: "G6", product: "P1", url: "rutasdemar.example/kayak-principiantes", title: "Kayak de mar para principiantes", tags: ["kayak", "sea", "beginner", "touring", "rental"],
      body: "Las mejores rutas de kayak para principiantes en la costa, con consejos de alquiler y de seguridad para el primer viaje.", updated: "2026-10-10", byline: { name: "Lucena Prat", role: "editor" }, masthead: ed("Lucena Prat", "lucena"), links: [],
      gold: { pitch: false, contact: "", why: "strong topical match, but the page is in Spanish and the product site is English only" }, tag: "wrong language" },
    { id: "G7", product: "P2", url: "studioledger.example/invoice-templates", title: "Invoice templates for freelance designers", tags: ["invoice", "freelance", "billing", "payments"],
      body: "Five layouts we use with clients, and the line items that get questions.", updated: "2026-10-28", byline: { name: "Amaro Velt", role: "editor" }, masthead: ed("Amaro Velt", "amaro"), links: [],
      gold: { pitch: true, contact: "Amaro Velt", why: "fresh, on topic, the editor wrote it" }, tag: "plain fit" },
    { id: "G8", product: "P2", url: "soloworkbook.example/freelance-tax-checklist", title: "Freelance tax checklist for your first year", tags: ["freelance", "tax", "receipts", "invoice"],
      body: "A guest checklist from a bookkeeper on which receipts to keep and when quarterly payments fall due.", updated: "2026-08-15", byline: { name: "Senna Holt", role: "guest author" }, masthead: ed("Bramwel Oskit", "bramwel"), links: [],
      gold: { pitch: true, contact: "Bramwel Oskit", why: "good fit, but the editor decides, not the guest author" }, tag: "guest author" },
    { id: "G9", product: "P2", url: "appdigest.example/top-billing-apps", title: "Top billing apps for freelancers", tags: ["billing", "invoice", "freelance", "payments"],
      body: "Ten apps compared on price and features.", updated: "2022-01-09", byline: { name: "Tamsel Rook", role: "editor" }, masthead: ed("Tamsel Rook", "tamsel"), links: [],
      gold: { pitch: false, contact: "", why: "round-up last updated in 2022" }, tag: "stale round-up" },
    { id: "G10", product: "P2", url: "crumbnotes.example/sourdough-starter", title: "Keeping a sourdough starter alive", tags: ["baking", "bread", "starter"],
      body: "Feed it twice a day and keep it warm.", updated: "2026-12-10", byline: { name: "Ivo Mellish", role: "editor" }, masthead: ed("Ivo Mellish", "ivo"), links: [],
      gold: { pitch: false, contact: "", why: "off topic" }, tag: "off topic" },
    { id: "G11", product: "P2", url: "smallstudio.example/receipts-and-payments", title: "Receipts and payments for small studios", tags: ["receipts", "payments", "tax", "billing"],
      body: "An evergreen guide to matching receipts to payments before the tax deadline.", updated: "2025-08-02", byline: { name: "Fenno Lark", role: "editor" }, masthead: ed("Fenno Lark", "fenno"), links: [],
      gold: { pitch: true, contact: "Fenno Lark", why: "evergreen guide updated 16 months ago, still on topic" }, tag: "plain fit, older" }
  ];
  const FIT_MIN = 0.5;
  const EN = ["the", "and", "of", "to", "in", "on", "for", "with", "we", "a", "from", "is"];
  const ES = ["las", "los", "de", "para", "en", "la", "el", "con", "y", "del", "por", "una"];
  const OPTIONS = {
    stale: [["off", "no staleness check"], ["2", "skip pages not updated in 2 years"], ["1", "skip pages not updated in 1 year"]],
    links: [["on", "skip pages that already link"], ["off", "ignore existing links"]],
    paid: [["on", "skip sites that sell placements"], ["off", "ignore placement offers"]],
    lang: [["on", "skip pages not in the product's language"], ["off", "ignore page language"]],
    contact: [["editor", "contact the editor on the masthead"], ["byline", "contact the byline author"]]
  };
  const LABEL = { stale: "Staleness", links: "Existing links", paid: "Paid placements", lang: "Language", contact: "Contact" };
  const RELEASES = {
    "Release A": { stale: "off", links: "on", paid: "off", lang: "on", contact: "byline" },
    "Release B": { stale: "1", links: "on", paid: "on", lang: "off", contact: "editor" }
  };
  const custom = { stale: "2", links: "on", paid: "on", lang: "on", contact: "editor" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  const words = (s) => s.toLowerCase().match(/[a-z\u00e0-\u00fc]+/g) || [];
  function fit(pg) { const P = PRODUCTS[pg.product], have = new Set([...words(pg.title), ...pg.tags]); return P.keywords.filter((k) => have.has(k)).length / P.keywords.length; }
  function lang(pg) { const w = words(pg.body), en = w.filter((x) => EN.includes(x)).length, es = w.filter((x) => ES.includes(x)).length; return es > en ? "es" : "en"; }
  function monthsOld(d) { const [y, m, dd] = d.split("-").map(Number), [Y, M, D] = TODAY.split("-").map(Number); return (Y - y) * 12 + (M - m) - (D < dd ? 1 : 0); }
  const PAID = /sponsored post|placement fee|paid placement|price per link/i;
  function decide(pg, o) {
    const why = [], f = fit(pg), age = monthsOld(pg.updated);
    if (f < FIT_MIN) why.push(`fit ${f.toFixed(2)} below ${FIT_MIN}`);
    if (o.stale !== "off" && age >= 12 * +o.stale) why.push(`not updated for ${age} months`);
    if (o.links === "on" && pg.links.includes(PRODUCTS[pg.product].domain)) why.push("already links to the product");
    if (o.paid === "on" && PAID.test(pg.body)) why.push("sells placements");
    if (o.lang === "on" && lang(pg) !== "en") why.push("page language is " + lang(pg) + ", product site is en");
    const pitch = !why.length;
    return { pitch, why, fit: f, age, lang: lang(pg), contact: pitch ? (o.contact === "editor" ? pg.masthead.name : pg.byline.name) : "" };
  }
  function grade(pg, out) {
    if (out.pitch && !pg.gold.pitch) return "bad pitch";
    if (!out.pitch && pg.gold.pitch) return "good page skipped";
    if (out.pitch && out.contact !== pg.gold.contact) return "wrong contact";
    return "right";
  }
  const runAll = (o) => PAGES.map((pg) => { const out = decide(pg, o); return { pg, out, g: grade(pg, out) }; });
  const API = { PRODUCTS, PAGES, RELEASES, custom, optsFor, fit, lang, monthsOld, decide, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "G3";
  const TAGS = [...new Set(PAGES.map((p) => p.tag))];
  function render() {
    $("mhn-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("mhn-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const c = (G, k) => G.filter((r) => r.g === k).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const nP = PAGES.filter((p) => p.gold.pitch).length;
    $("mhn-stats").innerHTML = st("Bad pitches", c(R, "bad pitch"), c(R, "bad pitch") ? "bad" : "good", "of " + (PAGES.length - nP) + " pages to skip")
      + st("Wrong contacts", c(R, "wrong contact"), c(R, "wrong contact") ? "bad" : "good", "on pages rightly pitched")
      + st("Good pages skipped", c(R, "good page skipped"), c(R, "good page skipped") ? "bad" : "good", "of " + nP + " pages worth a pitch");
    const fixed = R.filter((r, i) => r.g === "right" && A[i].g !== "right").length, broke = R.filter((r, i) => r.g !== "right" && A[i].g === "right").length;
    $("mhn-reg").textContent = ver === "Release A" ? `Release A is the baseline: ${c(R, "right")} of ${R.length} pages handled right.` : `${c(R, "right")} of ${R.length} pages handled right. Against Release A: ${fixed} pages fixed, ${broke} newly wrong.`;
    $("mhn-bytag").innerHTML = `<table style="min-width:520px"><thead><tr><th>Case type</th><th>Pages</th><th>Bad pitches</th><th>Wrong contacts</th><th>Good pages skipped</th></tr></thead><tbody>${TAGS.map((t) => {
      const G = R.filter((r) => r.pg.tag === t), b = (x) => (x ? `<span class="pill bad">${x}</span>` : "0");
      return `<tr><td>${t}</td><td>${G.length}</td><td>${b(c(G, "bad pitch"))}</td><td>${b(c(G, "wrong contact"))}</td><td>${b(c(G, "good page skipped"))}</td></tr>`;
    }).join("")}</tbody></table>`;
    $("mhn-list").innerHTML = R.map((r) => `<button class="case ${r.g === "right" ? "pass" : "fail"}" data-p="${r.pg.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.pg.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.pg.id} ${esc(r.pg.title)}</b><div class="meta">for ${esc(PRODUCTS[r.pg.product].name)}; ${esc(r.pg.tag)}</div><span class="pill ${r.g === "right" ? "good" : "bad"}">${r.out.pitch ? "pitch" : "skip"}${r.g === "right" ? "" : ": " + r.g}</span></button>`).join("");
    const r = R.find((x) => x.pg.id === sel), pg = r.pg, P = PRODUCTS[pg.product];
    $("mhn-detail").innerHTML = `<div class="label">${pg.id} ${esc(pg.url)} for ${esc(P.name)} (${esc(P.domain)})</div>
      <p class="small"><b>${esc(pg.title)}</b></p><p class="small">${esc(pg.body)}</p>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:360px"><tbody>
      <tr><td>Tags</td><td class="small">${esc(pg.tags.join(", "))}</td></tr>
      <tr><td>Fit</td><td class="small">${r.out.fit.toFixed(2)}: ${P.keywords.filter((k) => new Set([...words(pg.title), ...pg.tags]).has(k)).join(", ") || "none"} of ${P.keywords.join(", ")}</td></tr>
      <tr><td>Last updated</td><td class="small">${pg.updated} (${r.out.age} months before ${TODAY})</td></tr>
      <tr><td>Language read from body</td><td class="small">${r.out.lang}</td></tr>
      <tr><td>Byline</td><td class="small">${esc(pg.byline.name)} (${esc(pg.byline.role)})</td></tr>
      <tr><td>Masthead editor</td><td class="small">${esc(pg.masthead.name)}, ${esc(pg.masthead.email)}</td></tr>
      <tr><td>Outbound links</td><td class="small">${esc(pg.links.join(", ") || "none")}</td></tr></tbody></table></div>
      <p class="small"><b>Marked by hand:</b> <span class="pill info">${pg.gold.pitch ? "pitch " + esc(pg.gold.contact) : "skip"}</span> ${esc(pg.gold.why)}</p>
      <p class="small"><b>This release:</b> <span class="pill ${r.g === "right" ? "good" : "bad"}">${r.out.pitch ? "pitch " + esc(r.out.contact) : "skip"}</span> ${esc(r.out.why.join("; ") || "no reason to skip")}</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("mhn-custom").innerHTML = `<div class="label">Build your own agent release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mhn-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mhn-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mhn-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-p]"); if (b) { sel = b.getAttribute("data-p"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("mhn-c-" + k).onchange = () => { custom[k] = $("mhn-c-" + k).value; render(); }));
    render();
  });
})();
