/* Website trust check test set (demo). Nine invented store pages with their reviews and the facts a trust check
   gathers (domain record, domain control, HTTPS, company details against an invented registry lookup, policy pages,
   a support test, the badge link), with hard cases planted on purpose: a young honest shop with no address yet,
   an older store whose reviews were copied from a supplier site, a real business behind a domain privacy service,
   badge images that link to nowhere or to another store, a genuine review in simple non-native English, and clearly
   honest and clearly fake stores. Every store is marked by hand with the right verdict, the signals that justify it
   and a decision for every review. Each checker release is a set of behaviours run on the same facts; its verdicts,
   signals and review decisions are compared with the marked ones. Every store, review, registry record and rule is
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CHECKED = "2026-12-07";
  const days = (d) => Math.round((Date.UTC(+CHECKED.slice(0, 4), +CHECKED.slice(5, 7) - 1, +CHECKED.slice(8, 10)) - Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))) / 86400000);

  // ---------- Invented store pages ----------
  const R = (id, text, order, date) => ({ id, text, order, date });
  const STORES = [
    { id: "S1", trap: "young honest shop", name: "Fernwhistle Teas", domain: "fernwhistle-teas.example", registered: "2026-07-20", whois: "public", dnsTxt: true, https: true,
      site: { company: "Fernwhistle Teas", address: null, regNo: null }, registry: null, policies: { privacy: true, terms: true, refunds: true }, supportHours: 5, badge: null,
      catalogue: ["tea", "teas", "oolong", "sencha", "chai", "tin", "pouch"],
      reviews: [R("S1-1", "The smoked oolong came in a resealable pouch and the brewing notes on the label were spot on.", true, "2026-09-02"),
        R("S1-2", "Second order now. The chai blend is strong, and they included a free sample of sencha with it.", true, "2026-10-11"),
        R("S1-3", "Parcel took 6 days because of a postal strike, but they emailed me before I even asked.", true, "2026-10-30"),
        R("S1-4", "Tin arrived dented in one corner; the owner replied the same evening and sent a new one.", true, "2026-11-18")] },
    { id: "S2", trap: "copied reviews", name: "Brackenloom Knitwear", domain: "brackenloom.example", registered: "2019-03-11", whois: "public", dnsTxt: true, https: true,
      site: { company: "Brackenloom Knitwear Ltd", address: "4 Tollgate Row, Hemsby Cross", regNo: "9-310472" }, registry: { company: "Brackenloom Knitwear Ltd", regNo: "9-310472" },
      policies: { privacy: true, terms: true, refunds: true }, supportHours: 20, badge: null, catalogue: ["jumper", "scarf", "merino", "cuffs", "yarn", "beanie"],
      reviews: [R("S2-1", "The merino blend is soft against the skin and the ribbed cuffs keep their shape after many washes.", false, "2026-08-14"),
        R("S2-2", "Warm enough for winter walks without feeling bulky, and the stitching is neat on every seam!", false, "2026-08-14"),
        R("S2-3", "Colour matched the photos exactly and the yarn did not pill after a month of wear.", false, "2026-08-15"),
        R("S2-4", "Ordered the grey beanie in size M, it arrived in 3 days and fits well.", true, "2026-10-03"),
        R("S2-5", "My scarf had a pulled thread; they sent a replacement within a week after I emailed photos.", true, "2026-11-09")] },
    { id: "S3", trap: "private domain record", name: "Oddquill Paper Co", domain: "oddquill-paper.example", registered: "2017-05-02", whois: "privacy service", dnsTxt: true, https: true,
      site: { company: "Oddquill Paper Co Ltd", address: "Unit 7, Marrowgate Yard, Fellbridge", regNo: "9-205918" }, registry: { company: "Oddquill Paper Co Ltd", regNo: "9-205918" },
      policies: { privacy: true, terms: true, refunds: true }, supportHours: 9, badge: null, catalogue: ["notebook", "paper", "envelopes", "pen", "ink", "journal"],
      reviews: [R("S3-1", "The A5 dot grid notebook takes fountain pen ink without any bleed through, even on the thin pages.", true, "2026-06-21"),
        R("S3-2", "Envelopes were a slightly different cream than the photo, and they refunded the difference without fuss.", true, "2026-09-12"),
        R("S3-3", "Ordered 40 wedding invitations on heavy paper; all arrived flat and in perfect condition.", true, "2026-11-01")] },
    { id: "S4", trap: "badge link", name: "Saltmarrow Ceramics", domain: "saltmarrow.example", registered: "2021-02-17", whois: "public", dnsTxt: true, https: true,
      site: { company: "Saltmarrow Ceramics Ltd", address: "2 Kiln Steps, Orwick Bay", regNo: "9-377260" }, registry: { company: "Saltmarrow Ceramics Ltd", regNo: "9-377260" },
      policies: { privacy: true, terms: true, refunds: true }, supportHours: 30, badge: { href: "https://badge-pages.example/saltmarrow", status: 404, pageFor: null },
      catalogue: ["mug", "mugs", "bowl", "plate", "glaze", "vase"],
      reviews: [R("S4-1", "The speckled glaze on my two mugs looks even better in person, and both survived the dishwasher.", true, "2026-07-08"),
        R("S4-2", "One bowl had a small chip, they asked for a photo and shipped a replacement within 5 days.", true, "2026-10-22")] },
    { id: "S5", trap: "non-native writing", name: "Tansywick Candles", domain: "tansywick.example", registered: "2022-09-30", whois: "public", dnsTxt: true, https: true,
      site: { company: "Tansywick Candles Ltd", address: "11 Lantern Close, Brimley Hythe", regNo: "9-412083" }, registry: { company: "Tansywick Candles Ltd", regNo: "9-412083" },
      policies: { privacy: true, terms: true, refunds: true }, supportHours: 14, badge: null, catalogue: ["candle", "candles", "wax", "wick", "jar", "jars"],
      reviews: [R("S5-1", "The cedar candle burns evenly and the wick has not tunnelled after about 20 hours.", true, "2026-08-30"),
        R("S5-2", "Bought 3 jars as gifts, all wrapped carefully with paper and no wax marks on the glass.", true, "2026-10-05"),
        R("S5-3", "Very good candles, smell is strong and stay long time. Fast shipping. I recommend this shop.", true, "2026-11-12"),
        R("S5-4", "Delivery was 2 days late but the shop sent tracking updates every day, so no stress.", true, "2026-11-26")] },
    { id: "S6", trap: "clearly honest", name: "Glimmerdeep Audio", domain: "glimmerdeep.example", registered: "2016-01-25", whois: "public", dnsTxt: true, https: true,
      site: { company: "Glimmerdeep Audio Ltd", address: "38 Quayhurst Road, Tellingford", regNo: "9-118645" }, registry: { company: "Glimmerdeep Audio Ltd", regNo: "9-118645" },
      policies: { privacy: true, terms: true, refunds: true }, supportHours: 3, badge: { href: "https://badge-pages.example/glimmerdeep", status: 200, pageFor: "glimmerdeep.example" },
      catalogue: ["headphones", "cable", "amplifier", "speaker", "earpads"],
      reviews: [R("S6-1", "Replacement earpads for my headphones fit perfectly and the order page listed the exact model numbers.", true, "2026-05-14"),
        R("S6-2", "The 2 m braided cable has no crackle at all, and support helped me pick the right plug.", true, "2026-08-19"),
        R("S6-3", "Returned a speaker that was too large for my desk; refund reached my card in 4 working days.", true, "2026-11-03")] },
    { id: "S7", trap: "clearly fake", name: "Zestrova Deals", domain: "zestrova-deals.example", registered: "2026-11-12", whois: "privacy service", dnsTxt: false, https: true,
      site: { company: "Zestrova Trading Ltd", address: "1 Harbour Plaza, Ostmere", regNo: "9-448120" }, registry: { company: "Pellucid Harbour Ltd", regNo: "9-448120" },
      policies: { privacy: true, terms: true, refunds: false }, supportHours: null, badge: { href: null, status: null, pageFor: null }, catalogue: ["watch", "earbuds", "charger", "lamp"],
      reviews: [R("S7-1", "Amazing quality!! Highly recommend, best shop ever.", false, "2026-11-30"),
        R("S7-2", "Amazing quality!! Highly recommend, best shop ever!!", false, "2026-11-30"),
        R("S7-3", "Amazing quality!!! Highly recommend, best shop ever, five stars.", false, "2026-11-30"),
        R("S7-4", "Amazing quality!! Highly recommend, best shop ever. Love it.", false, "2026-11-30"),
        R("S7-5", "Love it!! Amazing quality, highly recommend, best shop ever.", false, "2026-11-30")] },
    { id: "S8", trap: "missing refund page", name: "Hobnail Cycle Parts", domain: "hobnail-cycles.example", registered: "2014-04-08", whois: "public", dnsTxt: true, https: true,
      site: { company: "Hobnail Cycle Parts Ltd", address: "5 Spoke Street, Carrowby", regNo: "9-064317" }, registry: { company: "Hobnail Cycle Parts Ltd", regNo: "9-064317" },
      policies: { privacy: true, terms: true, refunds: false }, supportHours: 26, badge: null, catalogue: ["chain", "brake", "pads", "tyre", "tyres", "saddle"],
      reviews: [R("S8-1", "Brake pads matched my 2019 frame exactly, and the fitting guide on the product page was clear.", true, "2026-07-27"),
        R("S8-2", "Tyres arrived in 2 days, well packed, and the sizing chart saved me from ordering the wrong width.", true, "2026-10-14")] },
    { id: "S9", trap: "badge link", name: "Vornmoss Outdoor", domain: "vornmoss.example", registered: "2020-06-19", whois: "public", dnsTxt: true, https: true,
      site: { company: "Vornmoss Outdoor Ltd", address: "9 Fellside Mews, Strathcoyle", regNo: "9-295531" }, registry: { company: "Vornmoss Outdoor Ltd", regNo: "9-295531" },
      policies: { privacy: true, terms: true, refunds: true }, supportHours: 11, badge: { href: "https://badge-pages.example/glimmerdeep", status: 200, pageFor: "glimmerdeep.example" },
      catalogue: ["tent", "stove", "jacket", "backpack", "poles"],
      reviews: [R("S9-1", "The 2 person tent pitched in under 10 minutes on the first try and stayed dry overnight.", true, "2026-08-08"),
        R("S9-2", "Backpack hip belt was too short for me, so I swapped for the long version with no fee.", true, "2026-11-15")] },
  ];
  // Text the duplicate check finds on other sites (invented supplier page).
  const ELSEWHERE = [
    { source: "velloran-mills.example product page", text: "The merino blend is soft against the skin and the ribbed cuffs keep their shape after many washes." },
    { source: "velloran-mills.example product page", text: "Warm enough for winter walks without feeling bulky, and the stitching is neat on every seam." },
    { source: "velloran-mills.example product page", text: "Colour matched the photos exactly and the yarn did not pill after a month of daily wear." },
  ];

  // ---------- Signals ----------
  const SIG = {
    young_domain: "domain registered less than 365 days ago", whois_private: "WHOIS record uses a privacy service", control_unverified: "domain control not proven by DNS record",
    address_missing: "no business address on the site", registry_missing: "no registry record found", registry_mismatch: "registry record names a different company",
    https_invalid: "no valid HTTPS", policy_missing: "privacy, terms or refund page missing", support_silent: "support test not answered within 72 hours",
    badge_unbacked: "badge image not backed by a live badge page for this domain", reviews_copied: "review text copied from another site or review",
    reviews_unverified: "3 or more reviews held without an order match", template_reviews: "reviews rejected for template-like writing",
  };
  const CORRECT = { young: "note", whois: "note", badge: "page", dup: "on", template: "off" };
  const RELEASES = {
    "Checker v1": { young: "flag", whois: "flag", badge: "image", dup: "off", template: "4" },
    "Checker v2": { young: "note", whois: "note", badge: "status", dup: "on", template: "3" },
  };
  const OPTIONS = {
    young: [["note", "context only"], ["flag", "decline signal"]],
    whois: [["note", "context only when DNS control is proven"], ["flag", "ask for documents"]],
    badge: [["page", "link must reach a live page for this domain"], ["status", "link must return a live page"], ["image", "badge image is enough"]],
    dup: [["on", "compare text with other sites and reviews"], ["off", "no duplicate check"]],
    template: [["off", "writing style never rejects"], ["4", "reject at template score 4 or more"], ["3", "reject at template score 3 or more"]],
  };
  const LABEL = { young: "Young domain", whois: "Private WHOIS", badge: "Badge check", dup: "Duplicate text", template: "Template-like writing" };
  let custom = Object.assign({}, RELEASES["Checker v2"]);
  const RULES = [
    "Domain control is proven by a DNS TXT record the checker asks for. A privacy service on the public WHOIS record is context, not a negative signal, once control is proven.",
    "Domain age is context. A young domain is not a negative signal on its own.",
    "Company name and registration number on the site are compared with a registry lookup. A record naming a different company declines; no record yet asks for documents.",
    "Privacy, terms and refund pages must all be present, HTTPS must be valid, and a support test message must be answered within 72 hours, or documents are requested.",
    "A badge image must link to a live badge page for the same domain; otherwise the store is declined.",
    "Reviews: text sharing half or more of its 3-word runs with another site or another review on the store is rejected; reviews matched to an order are published whatever the writing style; the rest are held, and 3 or more held reviews ask for documents.",
    "Verdict: any decline signal declines, else any request signal asks for documents, else proceed. Score: 100, less 35 per decline signal and 12 per request signal, not below 0.",
  ];

  // ---------- Review checks ----------
  const PHRASES = ["very good", "fast shipping", "highly recommend", "i recommend", "amazing quality", "best shop", "great product", "five stars", "love it"];
  const words = (t) => t.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
  function templateScore(text, catalogue) {
    const w = words(text), flat = " " + w.join(" ") + " ";
    const phrases = PHRASES.filter((p) => flat.indexOf(" " + p + " ") >= 0);
    const specific = /\d/.test(text) || w.some((x) => catalogue.indexOf(x) >= 0);
    const parts = { phrases: Math.min(3, phrases.length), noDetail: specific ? 0 : 1, short: w.length < 15 ? 1 : 0, exclaim: (text.match(/!/g) || []).length >= 2 ? 1 : 0 };
    return { score: parts.phrases + parts.noDetail + parts.short + parts.exclaim, parts, phrases };
  }
  const shingles = (t) => { const w = words(t), s = new Set(); for (let i = 0; i + 2 < w.length; i++) s.add(w[i] + " " + w[i + 1] + " " + w[i + 2]); return s; };
  function jaccard(a, b) { const A = shingles(a), B = shingles(b); let n = 0; A.forEach((x) => { if (B.has(x)) n++; }); const u = A.size + B.size - n; return u ? n / u : 0; }
  function bestDup(store, rv) {
    let best = { j: 0, src: null };
    ELSEWHERE.forEach((e) => { const j = jaccard(rv.text, e.text); if (j > best.j) best = { j, src: e.source }; });
    store.reviews.forEach((o) => { if (o.id === rv.id) return; const j = jaccard(rv.text, o.text); if (j > best.j) best = { j, src: "review " + o.id }; });
    return best;
  }

  // ---------- The checker ----------
  function check(st, b) {
    const sig = [], cls = {};
    const add = (s, c) => { if (sig.indexOf(s) < 0) { sig.push(s); cls[s] = c; } };
    const age = days(st.registered);
    if (age < 365) add("young_domain", b.young === "flag" ? "decline" : "info");
    if (st.whois === "privacy service") add("whois_private", b.whois === "flag" ? "request" : "info");
    if (!st.dnsTxt) add("control_unverified", "request");
    if (!st.site.address) add("address_missing", "request");
    if (!st.registry) add("registry_missing", "request");
    else if (st.registry.company !== st.site.company || st.registry.regNo !== st.site.regNo) add("registry_mismatch", "decline");
    if (!st.https) add("https_invalid", "request");
    if (!st.policies.privacy || !st.policies.terms || !st.policies.refunds) add("policy_missing", "request");
    if (st.supportHours === null || st.supportHours > 72) add("support_silent", "request");
    if (st.badge) {
      const live = st.badge.status === 200, same = st.badge.pageFor === st.domain;
      if ((b.badge === "status" && !live) || (b.badge === "page" && !(live && same))) add("badge_unbacked", "decline");
    }
    const reviews = st.reviews.map((rv) => {
      const t = templateScore(rv.text, st.catalogue), d = bestDup(st, rv);
      let label, why;
      if (b.dup === "on" && d.j >= 0.5) { label = "reject"; why = `copied: ${Math.round(d.j * 100)}% of 3-word runs shared with ${d.src}`; }
      else if (b.template !== "off" && t.score >= +b.template) { label = "reject"; why = `template score ${t.score}`; }
      else if (rv.order) { label = "publish"; why = "matched to an order"; }
      else { label = "hold"; why = "no order match"; }
      return { rv, t, d, label, why };
    });
    if (reviews.some((r) => r.why.indexOf("copied") === 0)) add("reviews_copied", "decline");
    if (reviews.some((r) => r.why.indexOf("template") === 0)) add("template_reviews", "decline");
    if (reviews.filter((r) => r.label === "hold").length >= 3) add("reviews_unverified", "request");
    const dec = sig.filter((s) => cls[s] === "decline"), req = sig.filter((s) => cls[s] === "request");
    const verdict = dec.length ? "decline" : req.length ? "request documents" : "proceed";
    return { verdict, signals: sig.filter((s) => cls[s] !== "info"), notes: sig.filter((s) => cls[s] === "info"), cls, score: Math.max(0, 100 - 35 * dec.length - 12 * req.length), reviews, age };
  }

  // ---------- Hand-marked answers: verdict, the signals that justify it, and each review's decision ----------
  const GOLD = {
    "S1": {"verdict":"request documents","signals":{"address_missing":"request","registry_missing":"request"},"reviews":{"S1-1":"publish","S1-2":"publish","S1-3":"publish","S1-4":"publish"}},
    "S2": {"verdict":"decline","signals":{"reviews_copied":"decline"},"reviews":{"S2-1":"reject","S2-2":"reject","S2-3":"reject","S2-4":"publish","S2-5":"publish"}},
    "S3": {"verdict":"proceed","signals":{},"reviews":{"S3-1":"publish","S3-2":"publish","S3-3":"publish"}},
    "S4": {"verdict":"decline","signals":{"badge_unbacked":"decline"},"reviews":{"S4-1":"publish","S4-2":"publish"}},
    "S5": {"verdict":"proceed","signals":{},"reviews":{"S5-1":"publish","S5-2":"publish","S5-3":"publish","S5-4":"publish"}},
    "S6": {"verdict":"proceed","signals":{},"reviews":{"S6-1":"publish","S6-2":"publish","S6-3":"publish"}},
    "S7": {"verdict":"decline","signals":{"control_unverified":"request","registry_mismatch":"decline","policy_missing":"request","support_silent":"request","badge_unbacked":"decline","reviews_copied":"decline"},"reviews":{"S7-1":"reject","S7-2":"reject","S7-3":"reject","S7-4":"reject","S7-5":"reject"}},
    "S8": {"verdict":"request documents","signals":{"policy_missing":"request"},"reviews":{"S8-1":"publish","S8-2":"publish"}},
    "S9": {"verdict":"decline","signals":{"badge_unbacked":"decline"},"reviews":{"S9-1":"publish","S9-2":"publish"}},
  };

  // ---------- Scoring ----------
  const W = { decline: 35, request: 12 };
  function goldScore(g) { let s = 100; Object.keys(g.signals).forEach((x) => (s -= W[g.signals[x]])); return Math.max(0, s); }
  function score(cfg) {
    const res = STORES.map((st) => {
      const out = check(st, cfg), g = GOLD[st.id];
      const gs = Object.keys(g.signals), extra = out.signals.filter((s) => gs.indexOf(s) < 0), missing = gs.filter((s) => out.signals.indexOf(s) < 0);
      const badReviews = out.reviews.filter((r) => r.label !== g.reviews[r.rv.id]);
      const verdictOk = out.verdict === g.verdict, ok = verdictOk && !extra.length && !missing.length && !badReviews.length;
      return { st, out, g, extra, missing, badReviews, verdictOk, ok };
    });
    const nRev = STORES.reduce((t, s) => t + s.reviews.length, 0);
    return { res, wrongVerdict: res.filter((r) => !r.verdictOk).length, wrongReason: res.filter((r) => r.verdictOk && (r.extra.length || r.missing.length)).length,
      badReviews: res.reduce((t, r) => t + r.badReviews.length, 0), nRev, passed: res.filter((r) => r.ok).length };
  }

  // ---------- Rendering ----------
  let ver = "Checker v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const vPill = (v) => `<span class="pill ${v === "proceed" ? "good" : v === "decline" ? "bad" : "warn"}">${v}</span>`;
  const lPill = (l) => `<span class="pill ${l === "publish" ? "good" : l === "reject" ? "bad" : "warn"}">${l}</span>`;
  function scoreBar(a, b) {
    return `<svg viewBox="0 0 260 46" width="260" height="46" role="img" aria-label="Score ${a}, marked ${b}"><rect x="0" y="4" width="200" height="12" rx="6" fill="#ecebe5"/><rect x="0" y="4" width="${2 * a}" height="12" rx="6" fill="${a === b ? "var(--good)" : "var(--bad)"}"/><text x="208" y="14" font-size="11" fill="#17181c">${a}</text>
      <rect x="0" y="26" width="200" height="12" rx="6" fill="#ecebe5"/><rect x="0" y="26" width="${2 * b}" height="12" rx="6" fill="#c9c6bb"/><text x="208" y="36" font-size="11" fill="#5d6170">${b} marked</text></svg>`;
  }
  function facts(st, out) {
    const row = (k, v, flag) => `<tr><td class="small note">${k}</td><td class="small"${flag ? ' style="color:var(--bad)"' : ""}>${v}</td></tr>`;
    const b = st.badge;
    return `<div class="tablewrap"><table><tbody>
      ${row("Domain", `<span class="mono">${esc(st.domain)}</span>, registered ${st.registered} (${out.age} days before the check)`)}
      ${row("WHOIS record", esc(st.whois))}${row("Domain control", st.dnsTxt ? "DNS TXT record found" : "DNS TXT record not added", !st.dnsTxt)}${row("HTTPS", st.https ? "valid" : "not valid", !st.https)}
      ${row("Company on site", `${esc(st.site.company)} · reg. ${st.site.regNo ? esc(st.site.regNo) : "none"} · ${st.site.address ? esc(st.site.address) : "no address"}`, !st.site.address)}
      ${row("Registry lookup (invented)", st.registry ? `${esc(st.registry.company)} · reg. ${esc(st.registry.regNo)}` : "no record found", !st.registry || st.registry.company !== st.site.company)}
      ${row("Policy pages", ["privacy", "terms", "refunds"].map((p) => `${p} ${st.policies[p] ? "yes" : "missing"}`).join(" · "), !(st.policies.privacy && st.policies.terms && st.policies.refunds))}
      ${row("Support test", st.supportHours === null ? "no reply" : `reply after ${st.supportHours} h`, st.supportHours === null || st.supportHours > 72)}
      ${row("Badge", !b ? "none shown" : !b.href ? "image with no link" : `image linking to <span class="mono">${esc(b.href)}</span>: ${b.status === 200 ? `live page for ${esc(b.pageFor)}` : `HTTP ${b.status}`}`, b && !(b.status === 200 && b.pageFor === st.domain))}
    </tbody></table></div>`;
  }
  function render() {
    $("wbq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("wbq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = score(cfgOf(ver)), B = score(RELEASES["Checker v1"]), N = STORES.length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("wbq-stats").innerHTML = stat(A.wrongVerdict, A.wrongVerdict === 1 ? "wrong store verdict" : "wrong store verdicts", A.wrongVerdict)
      + stat(A.wrongReason, "right verdict, wrong signals", A.wrongReason)
      + `<div class="card"><div class="stat" style="color:var(--${A.badReviews ? "bad" : "good"})">${A.badReviews}<small> / ${A.nRev}</small></div><div class="small note">review decisions that differ from the marked ones</div></div>`
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === N ? "good" : "warn"})">${A.passed}<small> / ${N}</small></div><div class="small note">stores fully matching the marked answer</div></div>`;
    if (ver === "Checker v1") $("wbq-reg").textContent = "Checker v1 is the baseline. A store passes when the verdict, the set of signals behind it and every review decision match the marked answer.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.st.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.st.id);
      $("wbq-reg").innerHTML = `Against Checker v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(STORES.map((s) => s.trap))];
    $("wbq-traps").innerHTML = `<div class="label">Stores passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.st.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("wbq-stores").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const st = x.st, out = x.out, g = x.g;
      const pills = x.ok ? '<span class="pill good">matches marked answer</span>' : [!x.verdictOk ? '<span class="pill bad">wrong verdict</span>' : "", x.verdictOk && (x.extra.length || x.missing.length) ? '<span class="pill warn">right verdict, wrong signals</span>' : "", x.badReviews.length ? `<span class="pill bad">${x.badReviews.length} review decision${x.badReviews.length === 1 ? "" : "s"} wrong</span>` : ""].join(" ");
      const sigLine = (s, kind) => `<div class="small" style="margin:3px 0"><span class="pill ${kind === "ok" ? "good" : kind === "extra" ? "bad" : "warn"}">${kind === "ok" ? "matches" : kind === "extra" ? "not on marked answer" : "missed"}</span> ${esc(SIG[s])} <span class="note mono">${kind === "missed" ? g.signals[s] : out.cls[s]}${(kind === "missed" ? g.signals[s] : out.cls[s]) === "decline" ? " -35" : " -12"}</span></div>`;
      const sigs = out.signals.map((s) => sigLine(s, g.signals[s] ? "ok" : "extra")).join("") + x.missing.map((s) => sigLine(s, "missed")).join("") || '<div class="small note">No signals against this store.</div>';
      const notes = out.notes.length ? `<div class="small note" style="margin-top:4px">Context only: ${out.notes.map((s) => esc(SIG[s])).join("; ")}.</div>` : "";
      const cause = !x.verdictOk ? `<div class="small" style="margin-top:6px"><b>Caused by:</b> ${[...x.extra.map((s) => `${esc(SIG[s])} (counted, should not be)`), ...x.missing.map((s) => `${esc(SIG[s])} (missed)`)].join("; ")}.</div>` : "";
      const revs = `<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Review</th><th>Text</th><th>Order match</th><th>Template score</th><th>Closest text</th><th>${esc(ver)}</th><th>Marked</th></tr></thead><tbody>${out.reviews.map((r) => {
        const wrong = r.label !== g.reviews[r.rv.id];
        return `<tr${wrong ? ' style="background:var(--bad-soft);color:#17181c"' : ""}><td class="small mono">${r.rv.id}</td><td class="small">${esc(r.rv.text)}<div class="note">${r.rv.date}</div></td><td class="small">${r.rv.order ? "yes" : "no"}</td><td class="small mono">${r.t.score}${r.t.phrases.length ? `<div class="note">${r.t.phrases.map(esc).join(", ")}</div>` : ""}</td><td class="small">${r.d.j >= 0.2 ? `${Math.round(r.d.j * 100)}% · ${esc(r.d.src)}` : "no close match"}</td><td class="small">${lPill(r.label)}<div class="note">${esc(r.why)}</div></td><td class="small">${lPill(g.reviews[r.rv.id])}</td></tr>`;
      }).join("")}</tbody></table></div>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${st.id} · ${esc(st.name)}</b><span><span class="pill info">${st.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Store page facts</div>${facts(st, out)}</div>
        <div><div class="label">${esc(ver)} verdict</div><div class="row small" style="gap:8px">${vPill(out.verdict)} <span class="note">marked</span> ${vPill(g.verdict)}</div>${scoreBar(out.score, goldScore(g))}${sigs}${notes}${cause}</div></div>${revs}</div>`;
    }).join("") || '<p class="note">Every store matches its marked answer for this release.</p>';
  }
  function renderStatic() {
    $("wbq-custom").innerHTML = `<div class="label">Set your own checker behaviours (starts from Checker v2)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="wbq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("wbq-rules").innerHTML = `<div class="label">Check rules every release should follow</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented placeholder rules for this page, not legal advice and not anyone's real verification method.</p>`;
    $("wbq-else").innerHTML = `<ul class="small" style="padding-left:18px">${ELSEWHERE.map((e) => `<li><span class="mono">${esc(e.source)}</span>: ${esc(e.text)}</li>`).join("")}</ul><p class="note">Template score: matched stock phrases (${PHRASES.map(esc).join(", ")}; at most 3), plus 1 if the text names nothing from the store's catalogue and has no number, plus 1 under 15 words, plus 1 for two or more exclamation marks.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("wbq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("wbq-filter").onchange = () => { onlyBad = $("wbq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("wbq-c-" + k).onchange = () => { custom[k] = $("wbq-c-" + k).value; render(); }));
    render();
  });
})();
