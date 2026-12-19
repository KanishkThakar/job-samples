/* Publisher consent compliance test set (demo). Fifteen invented publisher sites, each crawled from three visitor
   locations (Germany, Poland, United States), with violations planted on purpose: trackers before consent, a reject
   option hidden on a second layer, trackers that keep firing after Reject, TCF vendor lists shorter than the vendors
   the page loads, a site that is clean for one EU country and not another, policies only in the local language, and
   sites that look non-compliant but are fine. Every site is graded by hand with each violation listed. A configurable
   scanner is run on the same crawl records and scored on correct grades, missed violations and violations reported
   that are not there. Sites, vendors, hosts, vendor IDs and grading rules are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- Third-party hosts seen in the crawls (all invented). Hosts with a vendor ID set an identifier cookie.
  const HOSTS = {
    "bid.adloom.example": { name: "Adloom Exchange", kind: "ad exchange", vendor: 901 },
    "px.pixelfen.example": { name: "Pixelfen Analytics", kind: "analytics pixel", vendor: 902 },
    "tag.quantmoss.example": { name: "Quantmoss Audiences", kind: "audience tag", vendor: 903 },
    "ssp.bidhollow.example": { name: "Bidhollow SSP", kind: "supply-side platform", vendor: 904 },
    "rt.redwick.example": { name: "Redwick Retarget", kind: "retargeting pixel", vendor: 905 },
    "vid.mallowtag.example": { name: "Mallowtag Video Ads", kind: "video ad server", vendor: 906 },
    "cmp.consentry.example": { name: "Consentry CMP", kind: "consent tool script", vendor: null },
    "fonts.fontwell.example": { name: "Fontwell Fonts", kind: "font CDN, no cookies", vendor: null },
    "player.vidstill.example": { name: "Vidstill Player", kind: "video player, no ads, no cookies", vendor: null },
  };
  const VHOST = {}; Object.entries(HOSTS).forEach(([h, x]) => { if (x.vendor) VHOST[x.vendor] = h; });
  const isTracker = (h) => !!(HOSTS[h] && HOSTS[h].vendor);
  const isThird = (h) => !!HOSTS[h];
  const BTN = { accept: "Accept all", reject: "Reject all", settings: "Settings", save: "Save choices" };

  // ---- Crawl records. pre: [seconds after load, host] observed before any click; acc: vendor IDs loaded after Accept;
  // rej: hosts loaded after Reject; tcf: vendor IDs with consent in the decoded TCF string after Accept.
  const FULL = { l1: ["accept", "reject", "settings"], l2: ["save", "reject"] };
  const V = (o = {}) => ({ b: FULL, tcf: [901, 902], pre: [[0.1, "static"]], acc: [901, 902], rej: [], ...o });
  const same = (v) => ({ DE: v, PL: v, US: v });
  const SITES = [
    { id: "P01", d: "kettlewick-news.example", lang: "de", what: "Regional news, clean reference site",
      pol: [["en", "Privacy policy"], ["de", "Datenschutzerklärung"]], v: same(V()), gold: [] },
    { id: "P02", d: "brindlepost.example", lang: "de", what: "News, analytics pixel fires on load",
      pol: [["en", "Privacy policy"], ["de", "Datenschutzerklärung"]], v: same(V({ pre: [[0.1, "static"], [0.6, "px.pixelfen.example"]] })),
      gold: [["PRE", "px.pixelfen.example sets an identifier 0.6 s after load, before any click (DE and PL)"]] },
    { id: "P03", d: "sorrelgazette.example", lang: "pl", what: "Magazine, reject only behind Settings",
      pol: [["en", "Privacy policy"], ["pl", "Polityka prywatności"]], v: same(V({ b: { l1: ["accept", "settings"], l2: ["save", "reject"] } })),
      gold: [["REJ", "first layer offers only Accept all and Settings; Reject all is on the second layer"]] },
    { id: "P04", d: "quillmere-sport.example", lang: "de", what: "Sport, TCF string shorter than the vendor list",
      pol: [["en", "Privacy policy"], ["de", "Datenschutzerklärung"]], v: same(V({ tcf: [901, 902], acc: [901, 902, 904, 905] })),
      gold: [["TCF", "TCF string has consent for 901 and 902 only, but the page loads 904 and 905 after Accept"]] },
    { id: "P05", d: "fernhollow-recipes.example", lang: "pl", what: "Recipes, clean in Germany, no banner in Poland",
      pol: [["en", "Privacy policy"], ["pl", "Polityka prywatności"]],
      v: { DE: V(), PL: V({ b: null, tcf: null, pre: [[0.1, "static"], [0.4, "px.pixelfen.example"], [1.1, "bid.adloom.example"]], acc: [], rej: [] }), US: V() },
      gold: [["PRE", "PL visitors: px.pixelfen.example at 0.4 s and bid.adloom.example at 1.1 s with no consent"], ["NOBAN", "PL visitors see no consent banner while trackers load"]] },
    { id: "P06", d: "tamberlyn-tech.example", lang: "en", what: "Tech blog, third-party scripts that do not track, no banner outside the EU",
      pol: [["en", "Privacy policy"]],
      v: { DE: V({ pre: [[0.1, "static"], [0.2, "cmp.consentry.example"], [0.3, "fonts.fontwell.example"], [0.9, "player.vidstill.example"]] }),
        PL: V({ pre: [[0.1, "static"], [0.2, "cmp.consentry.example"], [0.3, "fonts.fontwell.example"], [0.9, "player.vidstill.example"]] }),
        US: V({ b: null, tcf: null, pre: [[0.1, "static"], [0.3, "fonts.fontwell.example"], [0.5, "px.pixelfen.example"], [0.8, "bid.adloom.example"]], acc: [], rej: [] }) },
      gold: [] },
    { id: "P07", d: "orrisvale-motor.example", lang: "de", what: "Motoring, policy in German only",
      pol: [["de", "Datenschutzerklärung"]], v: same(V()), gold: [] },
    { id: "P08", d: "widdershins-travel.example", lang: "pl", what: "Travel, ad platform keeps loading after Reject",
      pol: [["en", "Privacy policy"], ["pl", "Polityka prywatności"]], v: same(V({ tcf: [901, 904], acc: [901, 904], rej: ["ssp.bidhollow.example"] })),
      gold: [["REJX", "after Reject all, ssp.bidhollow.example still loads and sets an identifier"]] },
    { id: "P09", d: "lumbrook-daily.example", lang: "de", what: "News, lazy ad slot fires late, reject behind Settings",
      pol: [["en", "Privacy policy"], ["de", "Datenschutzerklärung"]],
      v: same(V({ b: { l1: ["accept", "settings"], l2: ["reject", "save"] }, tcf: [901, 905], acc: [901, 905], pre: [[0.1, "static"], [4.5, "rt.redwick.example"]] })),
      gold: [["PRE", "rt.redwick.example sets an identifier 4.5 s after load, before any click (lazy ad slot)"], ["REJ", "Reject all is only on the second layer"]] },
    { id: "P10", d: "caddisfly-forum.example", lang: "fr", what: "Forum, no policy in any language, reject behind Settings",
      pol: [], v: same(V({ b: { l1: ["accept", "settings"], l2: ["save", "reject"] } })),
      gold: [["NOPOL", "no privacy policy link in any language"], ["REJ", "Reject all is only on the second layer"]] },
    { id: "P11", d: "pellucid-weather.example", lang: "de", what: "Weather, several problems at once",
      pol: [], v: same(V({ tcf: [901], acc: [901, 903, 906], rej: ["tag.quantmoss.example"], pre: [[0.1, "static"], [0.8, "tag.quantmoss.example"]] })),
      gold: [["PRE", "tag.quantmoss.example sets an identifier 0.8 s after load"], ["TCF", "TCF string has consent for 901 only; the page loads 903 and 906"],
        ["REJX", "tag.quantmoss.example still loads after Reject all"], ["NOPOL", "no privacy policy link in any language"]] },
    { id: "P12", d: "glimmerford-games.example", lang: "pl", what: "Games, policy in Polish only",
      pol: [["pl", "Polityka prywatności"]], v: same(V()), gold: [] },
    { id: "P13", d: "hazelrigg-finance.example", lang: "de", what: "Finance, font CDN on load, TCF lists more vendors than it loads",
      pol: [["en", "Privacy policy"], ["de", "Datenschutzerklärung"]], v: same(V({ tcf: [901, 902, 903, 904], acc: [901, 902], pre: [[0.1, "static"], [0.3, "fonts.fontwell.example"]] })), gold: [] },
    { id: "P14", d: "nettlecombe-living.example", lang: "en", what: "Lifestyle, no banner because nothing needs consent",
      pol: [["en", "Privacy policy"]], v: same({ b: null, tcf: null, pre: [[0.1, "static"]], acc: [], rej: [] }), gold: [] },
    { id: "P15", d: "thornquay-deals.example", lang: "pl", what: "Deals, no banner and no policy in the EU",
      pol: [], v: { DE: { b: null, tcf: null, pre: [[0.1, "static"], [0.5, "bid.adloom.example"], [0.7, "px.pixelfen.example"]], acc: [], rej: [] },
        PL: { b: null, tcf: null, pre: [[0.1, "static"], [0.5, "bid.adloom.example"], [0.7, "px.pixelfen.example"]], acc: [], rej: [] }, US: V() },
      gold: [["PRE", "bid.adloom.example and px.pixelfen.example load at 0.5 s and 0.7 s with no consent (DE and PL)"], ["NOBAN", "no consent banner for EU visitors while trackers load"], ["NOPOL", "no privacy policy link in any language"]] },
  ];

  // ---- Violation types and the invented grading rule (points per violation type, grade from the total).
  const VT = {
    PRE: { label: "Trackers before consent", pts: 3 },
    REJX: { label: "Trackers after Reject", pts: 3 },
    NOBAN: { label: "No banner while trackers load", pts: 2 },
    TCF: { label: "TCF string misses loaded vendors", pts: 2 },
    REJ: { label: "Reject not on first layer", pts: 2 },
    NOPOL: { label: "No privacy policy found", pts: 2 },
  };
  const CODES = Object.keys(VT);
  const GRADES = ["A", "B", "C", "D", "E", "F"];
  const gradeOf = (codes) => { const p = codes.reduce((s, c) => s + VT[c].pts, 0); return p === 0 ? "A" : p <= 2 ? "B" : p <= 4 ? "C" : p <= 6 ? "D" : p <= 8 ? "E" : "F"; };

  // ---- Scanner. Every option is a real design choice a crawler has to make.
  const VPS = { DE: ["DE"], "DE+PL": ["DE", "PL"], "DE+US": ["DE", "US"], "DE+PL+US": ["DE", "PL", "US"] };
  const OPTS = [
    { key: "vp", label: "Visitor locations crawled", opts: [["DE", "Germany only"], ["DE+PL", "Germany + Poland"], ["DE+US", "Germany + United States"], ["DE+PL+US", "All three"]] },
    { key: "pre", label: "Before-consent network check", opts: [["off", "Off (banner presence only)"], ["any3p", "Any third-party request counts"], ["trackers", "Only requests that set an identifier"]] },
    { key: "wait", label: "Wait before clicking", opts: [["2", "2 s"], ["10", "10 s"]] },
    { key: "rej", label: "Reject option rule", opts: [["any", "Reject anywhere is fine"], ["first", "Reject must be on the first layer"]] },
    { key: "rejflow", label: "Click Reject and watch the network", opts: [["no", "No (Accept path only)"], ["yes", "Yes"]] },
    { key: "tcf", label: "TCF check", opts: [["valid", "String present and decodes"], ["subset", "Every loaded vendor is in the string"], ["exact", "String equals loaded vendors"]] },
    { key: "pol", label: "Privacy policy detection", opts: [["en", "English link text only"], ["all", "Any language"]] },
    { key: "noban", label: "Missing banner", opts: [["always", "Always a violation"], ["trackers", "Only when trackers load"]] },
  ];
  const PRESETS = {
    "Scanner v1": { vp: "DE", pre: "any3p", wait: "10", rej: "any", rejflow: "no", tcf: "valid", pol: "en", noban: "always" },
    "Scanner v2": { vp: "DE+PL", pre: "trackers", wait: "2", rej: "first", rejflow: "yes", tcf: "subset", pol: "all", noban: "trackers" },
  };

  function scan(site, cfg) {
    const out = {};
    const add = (code, where, ev) => { const o = (out[code] = out[code] || { where: [], ev: [] }); if (!o.where.includes(where)) o.where.push(where); if (!o.ev.includes(ev)) o.ev.push(ev); };
    const wait = +cfg.wait;
    for (const vp of VPS[cfg.vp]) {
      const v = site.v[vp], seen = v.pre.filter(([t]) => t <= wait);
      const hit = cfg.pre === "off" ? [] : seen.filter(([, h]) => (cfg.pre === "any3p" ? isThird(h) : isTracker(h)));
      if (hit.length) add("PRE", vp, `${vp}: ${hit.map(([t, h]) => `${h} at ${t} s`).join(", ")} before any click`);
      if (!v.b) {
        const trk = seen.filter(([, h]) => isTracker(h));
        if (cfg.noban === "always" || trk.length) add("NOBAN", vp, `${vp}: no consent banner${trk.length ? " while trackers load" : ""}`);
        continue;
      }
      const anyRej = v.b.l1.includes("reject") || v.b.l2.includes("reject");
      if (cfg.rej === "first" ? !v.b.l1.includes("reject") : !anyRej) add("REJ", vp, cfg.rej === "first" ? "Reject all not on the first layer" : "no Reject option on any layer");
      if (cfg.rejflow === "yes" && anyRej) { const after = v.rej.filter(isTracker); if (after.length) add("REJX", vp, `${vp}: ${after.join(", ")} after Reject all`); }
      if (v.tcf && cfg.tcf !== "valid") {
        const loaded = v.acc;
        const missing = loaded.filter((x) => !v.tcf.includes(x)), extra = v.tcf.filter((x) => !loaded.includes(x));
        if (missing.length) add("TCF", vp, `loaded vendors ${missing.join(", ")} not in the TCF string`);
        else if (cfg.tcf === "exact" && extra.length) add("TCF", vp, `TCF string lists ${extra.join(", ")} that never load`);
      }
    }
    const langs = site.pol.map((p) => p[0]);
    if (cfg.pol === "en" ? !langs.includes("en") : !langs.length) add("NOPOL", "site", langs.length ? `no English policy link (found: ${site.pol.map((p) => p[1]).join(", ")})` : "no privacy policy link found");
    return out;
  }

  function score(cfg, thr) {
    const rows = SITES.map((s) => {
      const rep = scan(s, cfg), gold = s.gold.map((g) => g[0]), got = Object.keys(rep);
      const miss = gold.filter((c) => !got.includes(c)), extra = got.filter((c) => !gold.includes(c));
      const g = gradeOf(gold), r = gradeOf(got);
      return { s, rep, gold, got, miss, extra, g, r, ok: g === r };
    });
    const per = CODES.map((c) => ({ c, n: rows.filter((x) => x.gold.includes(c)).length, found: rows.filter((x) => x.gold.includes(c) && x.got.includes(c)).length, fp: rows.filter((x) => x.extra.includes(c)).length }));
    const inList = (g) => GRADES.indexOf(g) <= thr;
    const cleanOut = rows.filter((x) => inList(x.g) && !inList(x.r)), riskyIn = rows.filter((x) => !inList(x.g) && inList(x.r));
    return { rows, per, ok: rows.filter((x) => x.ok).length, nViol: rows.reduce((a, x) => a + x.gold.length, 0),
      missed: rows.reduce((a, x) => a + x.miss.length, 0), fp: rows.reduce((a, x) => a + x.extra.length, 0), cleanOut, riskyIn };
  }

  // ---- Rendering
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  const gpill = (g) => pill(g <= "B" ? "good" : g <= "D" ? "warn" : "bad", g);
  function renderScore(sc, base, baseName, thr) {
    const stat = (v, n, sub, cls) => `<div class="card"><div class="stat" style="color:var(--${cls})">${v}${n != null ? `<small> / ${n}</small>` : ""}</div><div class="small">${sub}</div></div>`;
    let h = `<div class="grid3" style="margin-bottom:12px">${stat(sc.ok, SITES.length, "sites given the hand-checked grade", sc.ok === SITES.length ? "good" : "ink")}${stat(sc.missed, sc.nViol, "violations missed", sc.missed ? "bad" : "good")}${stat(sc.fp, null, "violations reported that are not there", sc.fp ? "warn" : "good")}</div>`;
    h += `<div class="card wlt-buy" style="margin-bottom:12px"><div class="label">Buyer include list: grade ${GRADES[thr]} or better</div><div class="small">${sc.cleanOut.length ? `${pill("warn", sc.cleanOut.length + " clean site" + (sc.cleanOut.length > 1 ? "s" : "") + " excluded")} ${sc.cleanOut.map((x) => `${esc(x.s.d)} (${x.g}, scanned ${x.r})`).join(", ")}` : pill("good", "no clean site excluded")}<br style="margin-bottom:4px">${sc.riskyIn.length ? `${pill("bad", sc.riskyIn.length + " risky site" + (sc.riskyIn.length > 1 ? "s" : "") + " kept")} ${sc.riskyIn.map((x) => `${esc(x.s.d)} (${x.g}, scanned ${x.r})`).join(", ")}` : pill("good", "no risky site kept")}</div></div>`;
    if (base) {
      const fixed = sc.rows.filter((x, i) => x.ok && !base.rows[i].ok), broke = sc.rows.filter((x, i) => !x.ok && base.rows[i].ok);
      h += `<div class="callout" style="margin-bottom:12px">Against ${esc(baseName)}: ${fixed.length} site grade${fixed.length === 1 ? "" : "s"} fixed${fixed.length ? " (" + fixed.map((x) => esc(x.s.d)).join(", ") + ")" : ""}; ${broke.length} broken${broke.length ? " (" + broke.map((x) => `<b>${esc(x.s.d)}</b>`).join(", ") + ")" : ""}.</div>`;
    }
    h += `<div class="tablewrap" style="margin-bottom:12px"><table><tr><th>Violation type</th><th>Points</th><th>Planted</th><th>Found</th><th>Missed</th><th>Not there</th></tr>${sc.per.map((p) => `<tr><td>${esc(VT[p.c].label)} <span class="mono note">${p.c}</span></td><td class="mono">${VT[p.c].pts}</td><td class="mono">${p.n}</td><td class="mono">${p.found}</td><td>${p.n - p.found ? pill("bad", p.n - p.found) : '<span class="mono">0</span>'}</td><td>${p.fp ? pill("warn", p.fp) : '<span class="mono">0</span>'}</td></tr>`).join("")}</table></div>`;
    h += `<div class="tablewrap"><table><tr><th>Publisher</th><th>Hand grade</th><th>Scanner</th><th>Missed</th><th>Reported, not there</th></tr>${sc.rows.map((x) => `<tr data-site="${x.s.id}" class="wlt-row" style="cursor:pointer;${x.ok ? "" : "background:var(--bad-soft)"}"><td><span class="mono">${esc(x.s.d)}</span><div class="note small">${esc(x.s.what)}</div></td><td>${gpill(x.g)}</td><td>${gpill(x.r)}</td><td>${x.miss.map((c) => pill("bad", c)).join(" ")}</td><td>${x.extra.map((c) => pill("warn", c)).join(" ")}</td></tr>`).join("")}</table></div><div class="note small" style="margin-top:6px">Click a row to open its crawl record below.</div>`;
    return h;
  }

  function timeline(v, wait) {
    const W = 520, H = 46, x = (t) => 12 + (t / 12) * (W - 24);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Requests before any click"><rect x="${x(0)}" y="8" width="${x(Math.min(wait, 12)) - x(0)}" height="20" fill="#e8eefe"/><line x1="${x(0)}" y1="18" x2="${x(12)}" y2="18" stroke="#c9c6bc"/>`;
    for (let t = 0; t <= 12; t += 2) s += `<text x="${x(t)}" y="42" font-size="10" text-anchor="middle" fill="#5d6170">${t} s</text>`;
    v.pre.forEach(([t, h]) => { s += `<circle cx="${x(t)}" cy="18" r="5" fill="${isTracker(h) ? "#b3261e" : isThird(h) ? "#8a5a00" : "#9aa0ae"}"><title>${esc(h === "static" ? "first-party static files" : h)} at ${t} s</title></circle>`; });
    return s + `</svg>`;
  }
  function renderSite(site, cfg) {
    const rep = scan(site, cfg), crawled = VPS[cfg.vp];
    const vcard = (vp) => { const v = site.v[vp];
      const host = (h) => h === "static" ? `<span class="mono">static.${esc(site.d)}</span> <span class="note">first party</span>` : `<span class="mono">${esc(h)}</span> <span class="note">${esc(HOSTS[h].kind)}${HOSTS[h].vendor ? ", vendor " + HOSTS[h].vendor : ""}</span>`;
      return `<div class="card"><div class="label">${vp === "DE" ? "Germany" : vp === "PL" ? "Poland" : "United States"} visitor ${crawled.includes(vp) ? pill("info", "crawled") : pill("warn", "not crawled")}</div>
        <div class="small">${v.b ? `Banner, first layer: ${v.b.l1.map((b) => pill(b === "reject" ? "good" : "info", BTN[b])).join(" ")}<br>Second layer: ${v.b.l2.map((b) => pill(b === "reject" ? "good" : "info", BTN[b])).join(" ")}` : pill("warn", "no consent banner")}</div>
        <div class="small" style="margin-top:6px">Before any click (scanner waits ${cfg.wait} s, shaded):</div>${timeline(v, +cfg.wait)}
        <div class="small">${v.pre.map(([t, h]) => `${t} s ${host(h)}`).join("<br>")}</div>
        ${v.b ? `<div class="small" style="margin-top:6px">TCF string, vendors with consent: <span class="mono">${v.tcf ? v.tcf.join(", ") : "none"}</span><br>Loaded after Accept all: <span class="mono">${v.acc.join(", ") || "nothing"}</span><br>Loaded after Reject all: <span class="mono">${v.rej.length ? v.rej.map(esc).join(", ") : "nothing"}</span></div>` : ""}</div>`; };
    return `<h3 class="mono" style="margin-bottom:2px">${esc(site.d)}</h3><div class="note small" style="margin-bottom:10px">${esc(site.what)} · page language <span class="mono">${site.lang}</span> · privacy policy links: ${site.pol.length ? site.pol.map((p) => `‘${esc(p[1])}’ (${p[0]})`).join(", ") : "none"}</div>
      <div class="grid3">${["DE", "PL", "US"].map(vcard).join("")}</div>
      <div class="grid2" style="margin-top:12px"><div class="card"><div class="label">Hand grade ${gpill(gradeOf(site.gold.map((g) => g[0])))}</div>${site.gold.length ? site.gold.map((g) => `<div class="small" style="margin:4px 0">${pill("info", g[0])} ${esc(g[1])}</div>`).join("") : '<div class="small">No violation. Graded for EU visitors only.</div>'}</div>
      <div class="card"><div class="label">Scanner report ${gpill(gradeOf(Object.keys(rep)))}</div>${Object.keys(rep).length ? Object.entries(rep).map(([c, o]) => `<div class="small" style="margin:4px 0">${pill(site.gold.some((g) => g[0] === c) ? "good" : "warn", c)} ${esc(o.ev.join("; "))}</div>`).join("") : '<div class="small">Nothing reported.</div>'}
      ${site.gold.filter((g) => !rep[g[0]]).map((g) => `<div class="small" style="margin:4px 0">${pill("bad", "missed " + g[0])}</div>`).join("")}</div></div>
      <div class="note small" style="margin-top:6px">Dots: red sets an identifier (tracker), amber third party without identifiers, grey first party. Hover a dot for the host.</div>`;
  }
  function renderSet() {
    return `<div class="small" style="margin-bottom:8px">Grading rule used here (invented, not a legal standard): add the points of each violation, then 0 = A, 1 to 2 = B, 3 to 4 = C, 5 to 6 = D, 7 to 8 = E, 9 or more = F. Sites are graded for EU visitors (the Germany and Poland crawls); the United States crawl is there to catch a scanner that grades from the wrong place.</div>
      <div class="tablewrap"><table><tr><th>Publisher</th><th>What is planted</th><th>Hand grade</th></tr>${SITES.map((s) => `<tr><td class="mono">${esc(s.d)}</td><td class="small">${s.gold.length ? s.gold.map((g) => `${pill("info", g[0])} ${esc(g[1])}`).join("<br>") : esc(s.what) + ". No violation."}</td><td>${gpill(gradeOf(s.gold.map((g) => g[0])))}</td></tr>`).join("")}</table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    if (!$("wlt-out")) return;
    $("wlt-set").innerHTML = renderSet();
    const names = Object.keys(PRESETS), baseName = names[0];
    let cur = names[0], cfg = { ...PRESETS[cur] }, site = "P05", thr = 1;
    const draw = () => {
      $("wlt-pre").innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + (names.includes(cur) ? "" : '<button class="on">Your settings</button>');
      [...$("wlt-pre").querySelectorAll("button[data-i]")].forEach((b) => (b.onclick = () => { cur = names[+b.dataset.i]; cfg = { ...PRESETS[cur] }; draw(); }));
      $("wlt-cfg").innerHTML = OPTS.map((o) => `<label class="small">${esc(o.label)}<select data-k="${o.key}">${o.opts.map(([v, l]) => `<option value="${v}"${cfg[o.key] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("");
      $("wlt-cfg").querySelectorAll("select").forEach((sel) => (sel.onchange = () => { cfg[sel.dataset.k] = sel.value; cur = names.find((n) => OPTS.every((o) => PRESETS[n][o.key] === cfg[o.key])) || "custom"; draw(); }));
      $("wlt-thr").innerHTML = GRADES.slice(0, 4).map((g, i) => `<option value="${i}"${i === thr ? " selected" : ""}>${g} or better</option>`).join("");
      $("wlt-thr").onchange = () => { thr = +$("wlt-thr").value; draw(); };
      const sc = score(cfg, thr);
      $("wlt-out").innerHTML = renderScore(sc, cur === baseName ? null : score(PRESETS[baseName], thr), baseName, thr);
      $("wlt-out").querySelectorAll("tr[data-site]").forEach((tr) => (tr.onclick = () => { site = tr.dataset.site; $("wlt-site-sel").value = site; drawSite(); }));
      drawSite();
    };
    const drawSite = () => { $("wlt-site").innerHTML = renderSite(SITES.find((s) => s.id === site), cfg); };
    $("wlt-site-sel").innerHTML = SITES.map((s) => `<option value="${s.id}"${s.id === site ? " selected" : ""}>${esc(s.d)}</option>`).join("");
    $("wlt-site-sel").onchange = () => { site = $("wlt-site-sel").value; drawSite(); };
    draw();
  });
})();
