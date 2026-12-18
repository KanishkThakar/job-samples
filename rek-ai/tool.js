/* Site search relevance test set (demo). Two invented Swedish sites (a municipality and an outdoor shop), labelled
   queries of seven kinds with graded relevance, three toy search model versions written for this page, a simulated
   click log that grows with days since installation, and a scorer for top-result accuracy, NDCG@5 and zero-result
   rate. It also scores the models against the click log itself, to show how much that flatters a click-trained model.
   Everything is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Two invented sites. Page: [id, title, page type, extra keywords from the page body] ----------
  const SITES = {
    kommun: { name: "Exempelby kommun", what: "municipal site", pages: [
      ["m1", "Ansök om bygglov", "e-service", "bygglov ansökan ansöka blankett bygga tillbyggnad"],
      ["m2", "Bygglov: när behövs det?", "info", "bygglov regler behövs bygga lov"],
      ["m3", "Nyhet: Kortare väntetid för bygglov i år", "news", "bygglov bygglov handläggning väntetid nyhet"],
      ["m4", "Bygga altan eller trädäck", "info", "altan trädäck uteplats bygglov bygge"],
      ["m5", "Anmäl attefallsåtgärd", "e-service", "attefall attefallshus anmälan bygga"],
      ["m6", "Ansök om plats i förskola", "e-service", "förskola plats ansökan kö barnomsorg"],
      ["m7", "Förskolor i Exempelby", "info", "förskola förskolor barnomsorg lista"],
      ["m8", "Nyhet: Ny förskola öppnar i Exempelby", "news", "förskola nyhet öppnar"],
      ["m9", "Sophämtning och avfallstaxa", "info", "sophämtning avfall taxa soptunna hämtning schema dag"],
      ["m10", "Återvinningscentralen: öppettider", "info", "återvinningscentral återvinningscentralen öppettider grovavfall"],
      ["m11", "Ansök om ekonomiskt bistånd", "e-service", "ekonomiskt bistånd försörjningsstöd ansökan"],
      ["m12", "Lediga jobb i kommunen", "info", "lediga jobb tjänster arbeta kommunen"],
      ["m13", "Parkeringstillstånd för rörelsehindrade", "e-service", "parkeringstillstånd parkering rörelsehindrad ansökan"],
      ["m14", "Felanmälan gata och park", "e-service", "felanmälan gatubelysning gata park väg"],
      ["m15", "Kontakta kommunen", "info", "kontakt telefon växel kommunen"],
      ["m16", "Simhallen: öppettider och priser", "info", "simhall simhallen öppettider priser bad simning"],
      ["m17", "Biblioteket: öppettider och lån", "info", "bibliotek biblioteket öppettider låna böcker"],
      ["m18", "Vatten och avlopp: avgifter", "info", "vatten avlopp va avgifter taxa"],
      ["m19", "Nyhet: Nya öppettider på simhallen i sommar", "news", "simhallen öppettider sommar nyhet"],
      ["m20", "Hemtjänst: ansök om stöd", "e-service", "hemtjänst äldreomsorg stöd ansökan"],
    ] },
    butik: { name: "Demohandeln", what: "outdoor shop", pages: [
      ["s1", "Regnjacka dam, vattentät", "product", "regnjacka jacka dam vattentät regn"],
      ["s2", "Regnjacka barn", "product", "regnjacka jacka barn regn"],
      ["s3", "Dunjacka herr, vinter", "product", "dunjacka vinterjacka jacka herr vinter"],
      ["s4", "Vandringskängor, vattentäta", "product", "vandringskängor kängor vandring vattentäta skor"],
      ["s5", "Löparskor herr", "product", "löparskor skor löpning herr"],
      ["s6", "Jackor", "category", "jackor jacka regnjacka vinterjacka"],
      ["s7", "Tält för 2 personer", "product", "tält personer camping"],
      ["s8", "Sovsäck vinter, komfort -5", "product", "sovsäck vinter camping"],
      ["s9", "Ryggsäck 30 liter", "product", "ryggsäck liter vandring"],
      ["s10", "Termos 1 liter", "product", "termos liter"],
      ["s11", "Returer och byten", "info", "returer retur returnera byta byten ångerrätt"],
      ["s12", "Leverans och frakt", "info", "leverans frakt leveranstid"],
      ["s13", "Storleksguide", "info", "storleksguide storlek mått"],
      ["s14", "Presentkort", "product", "presentkort"],
      ["s15", "Kampanj: rea på vinterjackor", "news", "rea vinterjackor vinterjacka jackor kampanj"],
    ] },
  };
  const PAGE = {}; for (const [site, S] of Object.entries(SITES)) for (const [id, title, type] of S.pages) PAGE[id] = { id, title, type, site };

  // ---------- Labelled test set: query, kind, and graded relevance (3 = the page the visitor needed) ----------
  const TYPES = ["exact", "misspelt", "no å/ä/ö", "synonym", "compound", "English", "no answer"];
  const Q = (site, type, rows) => rows.map(([q, rel, note]) => ({ site, type, q, rel: rel || {}, note }));
  const QUERIES = [].concat(
    Q("kommun", "exact", [["bygglov", { m1: 3, m2: 2, m4: 1, m3: 1 }, "Needs the application form, not the news story"], ["förskola", { m6: 3, m7: 2, m8: 1 }], ["sophämtning", { m9: 3 }], ["öppettider simhallen", { m16: 3, m19: 2 }], ["ekonomiskt bistånd", { m11: 3 }], ["lediga jobb", { m12: 3 }]]),
    Q("kommun", "misspelt", [["bygglv", { m1: 3, m2: 2, m4: 1, m3: 1 }], ["förskla", { m6: 3, m7: 2, m8: 1 }], ["sophämnting", { m9: 3 }], ["biblotek", { m17: 3 }], ["parkeringstilstånd", { m13: 3 }]]),
    Q("kommun", "no å/ä/ö", [["forskola", { m6: 3, m7: 2, m8: 1 }], ["atervinningscentral", { m10: 3 }], ["hemtjanst", { m20: 3 }]]),
    Q("kommun", "synonym", [["dagis", { m6: 3, m7: 2, m8: 1 }], ["socialbidrag", { m11: 3 }], ["tippen", { m10: 3 }], ["badhus", { m16: 3, m19: 1 }], ["trall", { m4: 3 }]]),
    Q("kommun", "compound", [["bygglovsansökan", { m1: 3, m2: 1 }], ["förskoleplats", { m6: 3, m7: 1 }], ["simhallsöppettider", { m16: 3, m19: 2 }], ["sophämtningsdag", { m9: 3 }], ["altanbygge", { m4: 3, m1: 1 }]]),
    Q("kommun", "English", [["building permit", { m1: 3, m2: 2, m4: 1 }], ["preschool application", { m6: 3, m7: 1 }], ["recycling centre opening hours", { m10: 3 }], ["swimming pool", { m16: 3, m19: 1 }], ["home care", { m20: 3 }], ["garbage collection", { m9: 3 }], ["patio", { m4: 3 }]]),
    Q("kommun", "no answer", [["pass ansökan", null, "Passports are not a municipal service: no page should be offered as a match"], ["fiskekort", null], ["bilbesiktning", null], ["parkeringsböter", null, "Not the parking permit page"], ["deklaration", null]]),
    Q("butik", "exact", [["regnjacka", { s1: 3, s2: 3, s6: 2 }], ["tält", { s7: 3 }], ["presentkort", { s14: 3 }], ["returer", { s11: 3 }], ["vinterjacka herr", { s3: 3, s6: 1, s15: 1 }, "Needs the product, not the sale banner"]]),
    Q("butik", "misspelt", [["regnjaka", { s1: 3, s2: 3, s6: 2 }], ["ryggsäk", { s9: 3 }], ["tältt", { s7: 3 }], ["sovsäk vinter", { s8: 3 }], ["presentkrot", { s14: 3 }]]),
    Q("butik", "no å/ä/ö", [["talt", { s7: 3 }], ["sovsack", { s8: 3 }], ["vandringskangor", { s4: 3 }]]),
    Q("butik", "synonym", [["regnställ", { s1: 3, s2: 3, s6: 1 }], ["skicka tillbaka", { s11: 3 }], ["storlekstabell", { s13: 3 }], ["när kommer mitt paket", { s12: 3 }]]),
    Q("butik", "compound", [["barnregnjacka", { s2: 3, s1: 1 }], ["damregnjacka", { s1: 3, s2: 1 }], ["vintersovsäck", { s8: 3 }], ["herrlöparskor", { s5: 3 }]]),
    Q("butik", "English", [["rain jacket", { s1: 3, s2: 3, s6: 2 }], ["hiking boots", { s4: 3 }], ["return policy", { s11: 3 }], ["gift card", { s14: 3 }], ["shipping", { s12: 3 }], ["sleeping bag", { s8: 3 }], ["backpack", { s9: 3 }]]),
    Q("butik", "no answer", [["kajak", null], ["cykelhjälm", null], ["regnjacka hund", null, "The shop sells no dog clothing"], ["vinterdäck", null]]),
  );
  QUERIES.forEach((x, i) => (x.id = (x.site === "kommun" ? "K" : "B") + String(i + 1).padStart(2, "0")));

  // ---------- Text handling ----------
  const STOP_WORDS = "och i på för om en ett att av till med när kommer mitt min hur jag vad det the of or and for a to my in is".split(" ");
  const fold = (s) => s.replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e");
  const STOP = new Set(STOP_WORDS.concat(STOP_WORDS.map(fold)));
  const tokens = (s) => s.toLowerCase().split(/[^a-z0-9åäöé]+/).filter((t) => t && !STOP.has(t));
  // Phrase synonyms used by models M2 and M3 (Swedish colloquial words and English queries on a Swedish site).
  const SYN = { "building permit": "bygglov", preschool: "förskola", application: "ansökan", "recycling centre": "återvinningscentral", "opening hours": "öppettider", "swimming pool": "simhall", "home care": "hemtjänst", "garbage collection": "sophämtning", patio: "altan", deck: "trädäck", dagis: "förskola", socialbidrag: "ekonomiskt bistånd", tippen: "återvinningscentral", badhus: "simhall", trall: "trädäck", "rain jacket": "regnjacka", "hiking boots": "vandringskängor", "return policy": "returer", "gift card": "presentkort", shipping: "frakt", "sleeping bag": "sovsäck", backpack: "ryggsäck", regnställ: "regnjacka", "skicka tillbaka": "returnera", storlekstabell: "storleksguide", paket: "leverans" };
  const SYN_KEYS = Object.keys(SYN).map((k) => [fold(k), fold(SYN[k])]).sort((a, b) => b[0].length - a[0].length);
  function osa(a, b) { // optimal string alignment distance: a swap of two neighbouring letters counts as one edit
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }

  // ---------- BM25 index per site, plain and with å/ä/ö folded. Title words count twice. ----------
  function buildIndex(pages, f) {
    const docs = pages.map(([id, title, , kw]) => { const ts = tokens(title).concat(tokens(title), tokens(kw)).map(f); const tf = {}; ts.forEach((t) => (tf[t] = (tf[t] || 0) + 1)); return { id, tf, len: ts.length }; });
    const df = {}; docs.forEach((d) => Object.keys(d.tf).forEach((t) => (df[t] = (df[t] || 0) + 1)));
    const avg = docs.reduce((s, d) => s + d.len, 0) / docs.length, N = docs.length;
    const bm = (t, d) => { const tf = d.tf[t]; if (!tf) return 0; const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5)); return idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.len / avg)); };
    return { docs, vocab: new Set(Object.keys(df)), bm };
  }
  const IDX = {}; for (const [site, S] of Object.entries(SITES)) IDX[site] = { raw: buildIndex(S.pages, (t) => t), fold: buildIndex(S.pages, fold) };

  // Swedish compound split against the site vocabulary, with linking -s- and förskola -> förskole-.
  function splitFull(t, V) {
    for (let i = t.length - 3; i >= 3; i--) {
      const pre = t.slice(0, i), rest = t.slice(i);
      const head = V.has(pre) ? pre : pre.endsWith("s") && V.has(pre.slice(0, -1)) ? pre.slice(0, -1) : pre.endsWith("e") && V.has(pre.slice(0, -1) + "a") ? pre.slice(0, -1) + "a" : null;
      if (!head) continue;
      if (V.has(rest)) return [head, rest];
      const more = splitFull(rest, V); if (more) return [head].concat(more);
    }
    return null;
  }
  function splitHead(t, V) { // longest known head, unknown tail kept out: this is where "parkeringsböter" goes wrong
    for (let i = t.length - 3; i >= 3; i--) { const pre = t.slice(0, i); const h = V.has(pre) ? pre : pre.endsWith("s") && V.has(pre.slice(0, -1)) ? pre.slice(0, -1) : null; if (h) return [h]; }
    return null;
  }
  // Expand one folded query token into groups of index terms (groups add up, alternatives inside a group take the max).
  function expand(t, V) {
    if (V.has(t)) return { how: "word", groups: [[[t, 1]]] };
    const full = splitFull(t, V); if (full) return { how: "compound", groups: full.map((p) => [[p, 0.9]]) };
    const maxD = t.length >= 8 ? 2 : t.length >= 4 ? 1 : 0; let best = maxD + 1, alts = [];
    for (const v of V) { if (Math.abs(v.length - t.length) > maxD) continue; const d = osa(t, v); if (d < best) { best = d; alts = [v]; } else if (d === best) alts.push(v); }
    if (best <= maxD) return { how: "fuzzy", groups: [alts.map((v) => [v, 0.8])] };
    const head = splitHead(t, V); if (head) return { how: "part of word", groups: [[[head[0], 0.7]]] };
    return { how: "none", groups: [] };
  }

  // ---------- Three toy model versions ----------
  function m1(site, q) { // keyword match on exact words
    const I = IDX[site].raw, ts = tokens(q), out = [];
    for (const d of I.docs) { const s = ts.reduce((a, t) => a + I.bm(t, d), 0); if (s > 0) out.push({ id: d.id, s }); }
    return { list: out.sort((a, b) => b.s - a.s).slice(0, 10), fallback: false };
  }
  function rewrite(q) { let s = " " + fold(q.toLowerCase()) + " "; for (const [k, v] of SYN_KEYS) s = s.split(" " + k + " ").join(" " + v + " "); return s.trim(); }
  function m2(site, q) { // folding, synonyms, compound split, typo tolerance, and a rule that most query words must match
    const I = IDX[site].fold, ts = tokens(rewrite(q)), ex = ts.map((t) => expand(t, I.vocab)), out = [];
    for (const d of I.docs) {
      let s = 0, hit = 0;
      for (const e of ex) { let ts2 = 0; for (const g of e.groups) ts2 += Math.max(0, ...g.map(([v, w]) => w * I.bm(v, d))); if (ts2 > 0) hit++; s += ts2; }
      if (s > 0 && (ts.length < 2 || hit / ts.length > 0.5)) out.push({ id: d.id, s });
    }
    return { list: out.sort((a, b) => b.s - a.s).slice(0, 10), fallback: false, explain: ts.map((t, i) => `${t}: ${ex[i].how}${ex[i].groups.length ? " → " + ex[i].groups.map((g) => g.map((x) => x[0]).join("|")).join(" + ") : ""}`) };
  }
  const qkey = (q) => fold(q.toLowerCase()).replace(/\s+/g, " ").trim();
  function m3(site, q, mem) { // M2 plus what the click log has learned, and popular pages instead of an empty page
    const base = m2(site, q), top = base.list.length ? base.list[0].s : 1, k = mem.byQuery[qkey(q)] || {}, tot = Object.values(k).reduce((a, b) => a + b, 0);
    const pop = mem.pop[site], maxPop = Math.max(1, ...Object.values(pop)), sc = {};
    for (const r of base.list) sc[r.id] = r.s / top;
    for (const [id, c] of Object.entries(k)) if (c / tot >= 0.1) sc[id] = (sc[id] || 0);
    const list = Object.keys(sc).map((id) => ({ id, s: sc[id] + (tot ? 1.2 * (k[id] || 0) / tot : 0) + 0.25 * (pop[id] || 0) / maxPop })).sort((a, b) => b.s - a.s).slice(0, 10);
    if (list.length) return { list, fallback: false, explain: base.explain, learned: tot };
    const tips = Object.keys(pop).sort((a, b) => pop[b] - pop[a]).slice(0, 3).map((id) => ({ id, s: 0 }));
    return { list: tips, fallback: true, explain: base.explain, learned: 0 };
  }
  const MODELS = [
    { key: "M1", name: "M1 keyword", run: (s, q) => m1(s, q), desc: "Exact words, BM25 ranking." },
    { key: "M2", name: "M2 + fuzzy, synonyms, compounds", run: (s, q) => m2(s, q), desc: "Folds å/ä/ö, maps synonyms and English terms, splits compounds, tolerates one or two typos, and drops pages that match half the query words or fewer." },
    { key: "M3", name: "M3 = M2 + click learning", run: (s, q, mem) => m3(s, q, mem), desc: "Adds what visitors clicked for the same query, a small popularity boost, and popular pages as search tips when nothing matches." },
  ];

  // ---------- Simulated click log after installation ----------
  // Visitors type common wordings. One in ten searches ends without a click and leaves no log row. Of the rest, 65%
  // click the page they needed, 25% click whatever M2 put first (position bias) and 10% a random page. In the first
  // 10 days a news story on the same topic (fourth field) draws half of the clicks for its family before that rule.
  const FAMILIES = {
    kommun: [[["m1"], [["bygglov", 5], ["ansöka bygglov", 2], ["bygglov ansökan", 1]], "m3"], [["m6"], [["förskola", 4], ["förskoleplats", 2], ["dagis", 1]], "m8"], [["m9"], [["sophämtning", 3], ["soptunna", 2]]],
      [["m16"], [["simhallen", 3], ["öppettider simhallen", 2]], "m19"], [["m10"], [["återvinningscentral", 2], ["tippen", 2]]], [["m12"], [["lediga jobb", 3], ["jobb", 2]]], [["m11"], [["ekonomiskt bistånd", 2], ["försörjningsstöd", 1]]],
      [["m17"], [["bibliotek", 2]]], [["m14"], [["felanmälan", 2]]], [["m15"], [["kontakt", 2]]], [["m20"], [["hemtjänst", 1]]], [["m13"], [["parkeringstillstånd", 1]]], [["m4"], [["altan", 1], ["trädäck", 1]]]],
    butik: [[["s1", "s2"], [["regnjacka", 4], ["regnjacka dam", 1]]], [["s3"], [["vinterjacka", 3], ["dunjacka", 1]], "s15"], [["s4"], [["vandringskängor", 2]]], [["s7"], [["tält", 3]]], [["s8"], [["sovsäck", 2]]],
      [["s9"], [["ryggsäck", 2]]], [["s11"], [["retur", 2], ["returer", 1]]], [["s12"], [["frakt", 2], ["leveranstid", 1]]], [["s13"], [["storleksguide", 1]]], [["s14"], [["presentkort", 2]]]],
  };
  const PER_DAY = { kommun: 20, butik: 15 }, MAX_DAY = 30, NEWS_DAYS = 10, DAYS = [1, 3, 7, 14, 30];
  const pickW = (r, arr) => { const tot = arr.reduce((a, x) => a + x[1], 0); let u = r() * tot; for (const x of arr) { u -= x[1]; if (u < 0) return x; } return arr[arr.length - 1]; };
  function buildLog() {
    const r = rng(20261218), log = [];
    for (let day = 1; day <= MAX_DAY; day++) for (const site of Object.keys(FAMILIES)) {
      const fams = FAMILIES[site].map((f) => [f, f[1].reduce((a, x) => a + x[1], 0)]);
      for (let n = 0; n < PER_DAY[site]; n++) {
        const fam = pickW(r, fams)[0], q = pickW(r, fam[1])[0], need = fam[0][Math.floor(r() * fam[0].length)], u = r();
        if (u < 0.1) continue;
        let page;
        if (fam[2] && day <= NEWS_DAYS && r() < 0.5) page = fam[2];
        else if (u < 0.1 + 0.65 * 0.9) page = need;
        else if (u < 0.1 + 0.9 * 0.9) { const l = m2(site, q).list; page = l.length ? l[0].id : need; }
        else { const ps = SITES[site].pages; page = ps[Math.floor(r() * ps.length)][0]; }
        log.push({ day, site, q, page });
      }
    }
    return log;
  }
  const LOG = buildLog();
  const MEM = {};
  function memory(day) {
    if (MEM[day]) return MEM[day];
    const byQuery = {}, pop = { kommun: {}, butik: {} };
    for (const e of LOG) { if (e.day > day) break; const k = qkey(e.q); (byQuery[k] = byQuery[k] || {})[e.page] = (byQuery[k][e.page] || 0) + 1; pop[e.site][e.page] = (pop[e.site][e.page] || 0) + 1; }
    return (MEM[day] = { byQuery, pop, rows: LOG.filter((e) => e.day <= day).length });
  }
  // "Clicks as labels": up to 150 log rows the model has already seen, with the clicked page taken as the right answer.
  function clickSet(day, site) {
    const rows = LOG.filter((e) => e.day <= day && (site === "all" || e.site === site)), r = rng(7 + day), out = [];
    const n = Math.min(150, rows.length); const pool = rows.slice();
    for (let i = 0; i < n; i++) { const j = i + Math.floor(r() * (pool.length - i)); [pool[i], pool[j]] = [pool[j], pool[i]]; const e = pool[i]; out.push({ id: "L" + (i + 1), site: e.site, type: "from click log", q: e.q, rel: { [e.page]: 3 } }); }
    return out;
  }

  // ---------- Scorer ----------
  function ndcg5(ids, rel) {
    const dcg = ids.slice(0, 5).reduce((a, id, i) => a + (Math.pow(2, rel[id] || 0) - 1) / Math.log2(i + 2), 0);
    const ideal = Object.values(rel).sort((a, b) => b - a).slice(0, 5).reduce((a, g, i) => a + (Math.pow(2, g) - 1) / Math.log2(i + 2), 0);
    return ideal ? dcg / ideal : 0;
  }
  function judge(model, query, mem) {
    const res = model.run(query.site, query.q, mem), ids = res.list.map((x) => x.id), answerable = Object.keys(query.rel).length > 0;
    const matched = res.fallback ? 0 : ids.length;
    if (!answerable) return { query, ids, fallback: res.fallback, answerable, ok: matched === 0, res };
    const top1 = ids.length > 0 && query.rel[ids[0]] === 3;
    return { query, ids, fallback: res.fallback, answerable, top1, ndcg: ndcg5(ids, query.rel), zero: matched === 0, ok: top1, res };
  }
  function summary(rows) {
    const a = rows.filter((r) => r.answerable), n = rows.filter((r) => !r.answerable), mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
    return { nA: a.length, nN: n.length, top1: mean(a.map((r) => +r.top1)), ndcg: mean(a.map((r) => r.ndcg)), zero: mean(a.map((r) => +r.zero)), noAns: n.filter((r) => r.ok).length };
  }
  function evaluate(set, day) { const mem = memory(day); return MODELS.map((m) => set.map((q) => judge(m, q, mem))); }

  // ---------- Rendering ----------
  const $ = (id) => document.getElementById(id);
  const pct = (x) => (isNaN(x) ? "–" : Math.round(100 * x) + "%");
  const COLORS = ["#8b93a7", "#c08a2c", "#2f5bea"];
  let tab = 2;
  function chart(site) {
    const W = 640, H = 240, L = 42, R = 150, T = 12, B = 34, xs = DAYS.map((_, i) => L + (i / (DAYS.length - 1)) * (W - L - R)), y = (v) => T + (1 - v) * (H - T - B);
    const held = QUERIES.filter((q) => site === "all" || q.site === site);
    const series = [];
    MODELS.forEach((m, mi) => series.push({ name: m.key + " test set", c: COLORS[mi], dash: "", v: DAYS.map((d) => summary(held.map((q) => judge(m, q, memory(d)))).top1) }));
    [1, 2].forEach((mi) => series.push({ name: MODELS[mi].key + " clicks as labels", c: COLORS[mi], dash: "5 4", v: DAYS.map((d) => summary(clickSet(d, site).map((q) => judge(MODELS[mi], q, memory(d)))).top1) }));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Top-result accuracy by days since installation">`;
    for (let i = 0; i <= 4; i++) { const v = i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v * 100}%</text>`; }
    DAYS.forEach((d, i) => (s += `<text x="${xs[i]}" y="${H - 16}" font-size="11" text-anchor="middle" fill="#5d6170">day ${d}</text>`));
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">days since installation (x axis not to scale)</text>`;
    series.forEach((se, k) => { s += `<path d="${se.v.map((v, i) => `${i ? "L" : "M"}${xs[i].toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${se.c}" stroke-width="2.2" stroke-dasharray="${se.dash}"/>`; se.v.forEach((v, i) => (s += `<circle cx="${xs[i]}" cy="${y(v)}" r="3" fill="${se.c}"/>`)); s += `<line x1="${W - R + 12}" x2="${W - R + 34}" y1="${T + 8 + k * 18}" y2="${T + 8 + k * 18}" stroke="${se.c}" stroke-width="2.2" stroke-dasharray="${se.dash}"/><text x="${W - R + 40}" y="${T + 12 + k * 18}" font-size="11" fill="#17181c">${se.name}</text>`; });
    return s + "</svg>";
  }
  function pageLabel(id, rel) { const p = PAGE[id], g = rel ? rel[id] || 0 : null; return `<span class="mono small">${id}</span> ${esc(p.title)} <span class="note">(${p.type}${g !== null ? ", grade " + g : ""})</span>`; }
  function render() {
    const site = $("rk-site").value, day = +$("rk-day").value, mode = $("rk-eval").value, mem = memory(day);
    const set = mode === "held" ? QUERIES.filter((q) => site === "all" || q.site === site) : clickSet(day, site);
    const res = evaluate(set, day), sums = res.map(summary);
    const seen = set.filter((q) => mem.byQuery[qkey(q.q)]).length;
    $("rk-stats").innerHTML = MODELS.map((m, i) => { const S = sums[i]; return `<div class="card"><div class="label">${esc(m.name)}</div><div class="stat">${pct(S.top1)} <small>top result right</small></div>
      <div class="small">NDCG@5 <b>${isNaN(S.ndcg) ? "–" : S.ndcg.toFixed(3)}</b> · zero results <b>${pct(S.zero)}</b> of ${S.nA} answerable${S.nN ? ` · no-answer queries handled <b>${S.noAns}/${S.nN}</b>` : ""}</div><div class="note small" style="margin-top:6px">${esc(m.desc)}</div></div>`; }).join("");
    $("rk-seen").innerHTML = `Day ${day}: the click log has ${mem.rows} rows; ${seen} of the ${set.length} queries scored here were typed word for word in it. ${mode === "held" ? "M1 and M2 do not learn, so only M3 changes with the day." : "Here the right answer is whatever was clicked, in rows M3 has already learned from."}`;
    const types = mode === "held" ? TYPES : ["from click log"];
    $("rk-types").innerHTML = `<table><tr><th>Query type</th><th>n</th>${MODELS.map((m) => `<th>${m.key} top-1</th><th>${m.key} NDCG@5</th><th>${m.key} zero</th>`).join("")}</tr>${types.map((t) => {
      const idx = set.map((q, i) => (q.type === t ? i : -1)).filter((i) => i >= 0); if (!idx.length) return "";
      const ss = res.map((rows) => summary(idx.map((i) => rows[i])));
      if (t === "no answer") return `<tr><td>${t}</td><td>${idx.length}</td>${ss.map((S) => `<td colspan="3">${S.noAns}/${S.nN} kept quiet <span class="note">(no page offered as a match)</span></td>`).join("")}</tr>`;
      return `<tr><td>${esc(t)}</td><td>${idx.length}</td>${ss.map((S) => `<td>${pct(S.top1)}</td><td>${S.ndcg.toFixed(2)}</td><td>${pct(S.zero)}</td>`).join("")}</tr>`;
    }).join("")}</table>`;
    $("rk-chart").innerHTML = chart(site);
    $("rk-tabs").innerHTML = MODELS.map((m, i) => `<button class="${i === tab ? "on" : ""}" data-i="${i}">${m.key}: ${res[i].filter((r) => !r.ok).length} wrong</button>`).join("");
    $("rk-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = +b.dataset.i; render(); }));
    const fails = res[tab].filter((r) => !r.ok);
    $("rk-fails").innerHTML = fails.length ? fails.slice(0, 40).map((r) => { const want = Object.keys(r.query.rel).filter((id) => r.query.rel[id] === 3);
      return `<div class="case fail"><div class="meta">${r.query.id} · ${esc(SITES[r.query.site].name)} · ${esc(r.query.type)}</div><b class="mono">${esc(r.query.q)}</b>${r.query.note ? ` <span class="note small">${esc(r.query.note)}</span>` : ""}
      <div class="small">Needed: ${want.length ? want.map((id) => pageLabel(id)).join(" or ") : "no page (nothing on this site answers it)"}</div>
      <div class="small">Got: ${r.ids.length ? (r.fallback ? '<span class="pill warn">search tips</span> ' : "") + pageLabel(r.ids[0], r.query.rel) : '<span class="pill bad">zero results</span>'}</div></div>`; }).join("") + (fails.length > 40 ? `<p class="note">and ${fails.length - 40} more</p>` : "") : '<p><span class="pill good">no failures</span></p>';
    tryQuery();
  }
  function tryQuery() {
    const site = $("rk-tsite").value, q = $("rk-q").value.trim(), mem = memory(+$("rk-day").value);
    const lab = QUERIES.find((x) => x.site === site && qkey(x.q) === qkey(q));
    if (!q) { $("rk-try").innerHTML = ""; return; }
    $("rk-try").innerHTML = MODELS.map((m) => { const r = m.run(site, q, mem);
      return `<div class="card"><div class="label">${m.key}</div>${r.fallback ? '<div class="small"><span class="pill warn">no match, showing search tips</span></div>' : ""}${r.list.length ? `<ol class="small" style="padding-left:18px;margin:4px 0">${r.list.slice(0, 5).map((x) => `<li>${pageLabel(x.id, lab ? lab.rel : null)}</li>`).join("")}</ol>` : '<span class="pill bad">zero results</span>'}
      ${r.explain ? `<div class="note small mono">${r.explain.map(esc).join("<br>")}</div>` : ""}${r.learned ? `<div class="note small">${r.learned} logged clicks for this exact query</div>` : ""}</div>`; }).join("") + (lab ? `<p class="small" style="grid-column:1/-1">This is labelled test query ${lab.id} (${esc(lab.type)}); grades shown are its labels.</p>` : `<p class="note small" style="grid-column:1/-1">Not in the labelled set, so no grades are shown.</p>`);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("rk-site").innerHTML = `<option value="all">Both sites</option>` + Object.entries(SITES).map(([k, S]) => `<option value="${k}">${esc(S.name)} (${S.what})</option>`).join("");
    $("rk-tsite").innerHTML = Object.entries(SITES).map(([k, S]) => `<option value="${k}">${esc(S.name)}</option>`).join("");
    $("rk-day").innerHTML = DAYS.map((d) => `<option value="${d}"${d === 7 ? " selected" : ""}>${d}</option>`).join("");
    $("rk-eval").innerHTML = `<option value="held">Labelled test set (${QUERIES.length} queries)</option><option value="clicks">Clicks as labels (rows M3 learned from)</option>`;
    ["rk-site", "rk-day", "rk-eval"].forEach((id) => ($(id).onchange = render));
    $("rk-q").oninput = tryQuery; $("rk-tsite").onchange = tryQuery;
    $("rk-q").value = "bygglov";
    $("rk-dl").onclick = () => { const blob = new Blob([JSON.stringify({ note: "Synthetic test set for a demo. Grades: 3 = the page the visitor needed, 2 = useful, 1 = related, absent = not relevant.", sites: SITES, queries: QUERIES }, null, 1)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "site-search-test-set.json"; a.click(); };
    render();
  });
})();
