/* B2B search relevance test set (demo). A synthetic Danish/English wholesale catalogue, three invented trade buyers
   with their own assortments, 33 buyer queries judged by hand (items that must, may and must never appear for that
   buyer), traps planted on purpose (part number formats, customer-specific assortments, Danish compounds for items
   listed in English, trade synonyms, variant floods, technical typos, queries that should return nothing), a small
   search engine whose features can be switched on and off, and a scorer for every ranking version.
   Everything is invented. Danish product text was written by a non-native speaker. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---------- Synthetic buyers and catalogue ----------
  const CUST = {
    C1: { name: "Ostrevik VVS ApS", kind: "plumbing installer", block: [], note: "has one agreement item (a press fitting elbow)" },
    C2: { name: "Kraelholm El A/S", kind: "electrical contractor", block: [], note: "has two agreement items (installation cable and a socket outlet)" },
    C3: { name: "Dunvelt Drift ApS", kind: "facility service team", block: ["GAS"], note: "may not order gas parts under its agreement" },
  };
  const CATS = { VVS: "Plumbing", GAS: "Gas", EL: "Electrical", TOOL: "Tools", FAST: "Fasteners", PPE: "Workwear (listed in English only)" };
  // [id, sku, English name, Danish name or "", variant group, category, popularity, agreement item for]
  const ITEMS = [
    ["9101", "NRD-KH-2012", "Ball valve brass full bore 1/2 in", "Kuglehane messing fuldt løb 1/2\"", "KH", "VVS", 70],
    ["9102", "NRD-KH-2034", "Ball valve brass full bore 3/4 in", "Kuglehane messing fuldt løb 3/4\"", "KH", "VVS", 90],
    ["9103", "NRD-KH-2010", "Ball valve brass full bore 1 in", "Kuglehane messing fuldt løb 1\"", "KH", "VVS", 60],
    ["9104", "NRD-KH-2015", "Ball valve brass full bore 1 1/4 in", "Kuglehane messing fuldt løb 1 1/4\"", "KH", "VVS", 30],
    ["9105", "NRD-KH-2041", "Ball valve with drain 1/2 in", "Kuglehane med aftap 1/2\"", "KHD", "VVS", 40],
    ["9106", "NRD-KH-2043", "Ball valve with drain 3/4 in", "Kuglehane med aftap 3/4\"", "KHD", "VVS", 45],
    ["9111", "NRD-GK-1012", "Gas ball valve 1/2 in yellow handle", "Gaskuglehane 1/2\" gult greb", "GK", "GAS", 35],
    ["9112", "NRD-GS-1150", "Gas hose 1.5 m", "Gasslange 1,5 m", "GS", "GAS", 20],
    ["9121", "VLX-RT-115", "Pipe wrench 1 1/2 in", "Rørtang 1 1/2\"", "RT", "TOOL", 50],
    ["9122", "VLX-RT-200", "Pipe wrench 2 in", "Rørtang 2\"", "RT", "TOOL", 40],
    ["9123", "VLX-VL-032", "Sink trap 32 mm", "Vandlås til håndvask 32 mm", "VL", "VVS", 55],
    ["9124", "VLX-SK-2032", "Hose clamp stainless 20-32 mm", "Slangeklemme rustfri 20-32 mm", "SK", "VVS", 45],
    ["9125", "VLX-SK-1625", "Hose clamp stainless 16-25 mm", "Slangeklemme rustfri 16-25 mm", "SK", "VVS", 40],
    ["9126", "NRD-MN-1063", "Pressure gauge 0-10 bar 63 mm", "Manometer 0-10 bar 63 mm", "MN", "VVS", 30],
    ["9127", "NRD-TH-0400", "Radiator thermostat head", "Termostathoved til radiator", "TH", "VVS", 65],
    ["9131", "VLX-PF-1590", "Press fitting elbow 15 mm, agreement item", "Pressfitting bøjning 15 mm, aftalevare", "PFA", "VVS", 25, "C1"],
    ["9132", "VLX-PF-1500", "Press fitting elbow 15 mm", "Pressfitting bøjning 15 mm", "PF", "VVS", 60],
    ["9141", "TBK-KB-140", "Cable tie black 140 x 3.6 mm, 100 pcs", "Kabelbinder sort 140 x 3,6 mm, 100 stk", "KB", "EL", 75],
    ["9142", "TBK-KB-200", "Cable tie black 200 x 4.8 mm, 100 pcs", "Kabelbinder sort 200 x 4,8 mm, 100 stk", "KB", "EL", 85],
    ["9143", "TBK-KB-300", "Cable tie black 300 x 4.8 mm, 100 pcs", "Kabelbinder sort 300 x 4,8 mm, 100 stk", "KB", "EL", 60],
    ["9144", "TBK-KB-370", "Cable tie black 370 x 7.6 mm, 100 pcs", "Kabelbinder sort 370 x 7,6 mm, 100 stk", "KB", "EL", 35],
    ["9145", "TBK-KBH-25", "Cable tie mount 25 x 25 mm", "Kabelbinderholder 25 x 25 mm", "KBH", "EL", 30],
    ["9151", "VLX-IK-3100", "Installation cable PVT 3G1.5, 100 m", "Installationskabel PVT 3G1,5, 100 m", "IK", "EL", 70],
    ["9152", "VLX-IK-3190", "Installation cable PVT 3G1.5, 100 m, agreement item", "Installationskabel PVT 3G1,5, 100 m, aftalevare", "IKA", "EL", 40, "C2"],
    ["9161", "TBK-SO-0100", "Socket outlet 1-gang white", "Stikkontakt 1-fag hvid", "SO", "EL", 55],
    ["9162", "TBK-SO-0190", "Socket outlet 1-gang white, agreement item", "Stikkontakt 1-fag hvid, aftalevare", "SOA", "EL", 20, "C2"],
    ["9163", "TBK-BP-0100", "Blank panel white", "Blindpanel hvid", "BP", "EL", 15],
    ["9171", "VLX-UN-0910", "Hex key set 1.5-10 mm, 9 pcs", "Sekskantnøglesæt 1,5-10 mm, 9 stk", "UN", "TOOL", 48],
    ["9172", "VLX-SN-0250", "Adjustable wrench 250 mm", "Svensknøgle 250 mm", "SN", "TOOL", 52],
    ["9173", "VLX-SN-0200", "Adjustable wrench 200 mm", "Svensknøgle 200 mm", "SN", "TOOL", 45],
    ["9174", "TBK-BH-0800", "Rotary hammer SDS-plus 800 W", "Borehammer SDS-plus 800 W", "BH", "TOOL", 35],
    ["9175", "TBK-KH-0450", "Claw hammer 450 g", "Klohammer 450 g", "KLH", "TOOL", 30],
    ["9176", "TBK-VS-1250", "Angle grinder 125 mm 1200 W", "", "VS", "TOOL", 40],
    ["9181", "NRD-MS-0820", "Hex head screw M8 x 20 zinc, 100 pcs", "Maskinskrue M8 x 20 forzinket, 100 stk", "MS", "FAST", 50],
    ["9182", "NRD-MS-0830", "Hex head screw M8 x 30 zinc, 100 pcs", "Maskinskrue M8 x 30 forzinket, 100 stk", "MS", "FAST", 55],
    ["9183", "NRD-MS-0840", "Hex head screw M8 x 40 zinc, 100 pcs", "Maskinskrue M8 x 40 forzinket, 100 stk", "MS", "FAST", 35],
    ["9184", "NRD-FS-1010", "Coach screw 10 x 100 zinc, 50 pcs", "Franskskrue 10 x 100 forzinket, 50 stk", "FS", "FAST", 30],
    ["9191", "TBK-WG-0008", "Work gloves nitrile coated, size 8", "", "WG", "PPE", 45],
    ["9192", "TBK-WG-0009", "Work gloves nitrile coated, size 9", "", "WG", "PPE", 55],
    ["9193", "TBK-WG-0010", "Work gloves nitrile coated, size 10", "", "WG", "PPE", 40],
    ["9194", "TBK-SS-0042", "Safety shoe S3 low, size 42", "", "SS", "PPE", 30],
    ["9195", "TBK-SS-0043", "Safety shoe S3 low, size 43", "", "SS", "PPE", 35],
    ["9196", "TBK-SS-0044", "Safety shoe S3 low, size 44", "", "SS", "PPE", 30],
    ["9197", "TBK-SG-0001", "Safety glasses clear", "", "SG", "PPE", 50],
  ].map(([id, sku, en, da, group, cat, pop, only]) => ({ id, sku, en, da, group, cat, pop, only: only || null }));
  const BY_ID = Object.fromEntries(ITEMS.map((it) => [it.id, it]));
  const allowed = (c, it) => (!it.only || it.only === c) && !CUST[c].block.includes(it.cat);

  // ---------- Hand-judged queries ----------
  // must / may: item ids, or "g:GROUP" for any variant of a product. never: id -> reason. first: the buyer's agreement
  // item must be ranked first. empty: the right answer is no result at all.
  const TRAPS = ["Part number format", "Customer assortment", "Danish compound, English listing", "Trade synonym", "Variant flood", "Technical typo", "Should return nothing", "Control"];
  const Q = [
    { id: "Q01", c: "C1", q: "kh2034", trap: 0, must: ["9102"], never: { "9106": "KH-2043 is one transposed digit away: a different valve" } },
    { id: "Q02", c: "C1", q: "NRD KH-2034", trap: 0, must: ["9102"], never: { "9106": "KH-2043 is one transposed digit away: a different valve" } },
    { id: "Q03", c: "C2", q: "kb200", trap: 0, must: ["9142"] },
    { id: "Q04", c: "C1", q: "installationskabel 3g1,5", trap: 1, must: ["9151"] },
    { id: "Q05", c: "C2", q: "installationskabel 3g1,5", trap: 1, must: ["9152"], may: ["9151"], first: true },
    { id: "Q06", c: "C1", q: "stikkontakt hvid", trap: 1, must: ["9161"] },
    { id: "Q07", c: "C2", q: "stikkontakt hvid", trap: 1, must: ["9162"], may: ["9161"], first: true },
    { id: "Q08", c: "C1", q: "pressfitting bøjning 15", trap: 1, must: ["9131"], may: ["9132"], first: true },
    { id: "Q09", c: "C1", q: "gaskuglehane 1/2", trap: 1, must: ["9111"] },
    { id: "Q10", c: "C3", q: "gaskuglehane 1/2", trap: 1, empty: true, never: { "9101": "a water valve offered for a gas query", "9105": "a water valve offered for a gas query" } },
    { id: "Q11", c: "C3", q: "arbejdshandsker nitril", trap: 2, must: ["g:WG"] },
    { id: "Q12", c: "C3", q: "sikkerhedssko", trap: 2, must: ["g:SS"] },
    { id: "Q13", c: "C1", q: "trykmåler", trap: 2, must: ["9126"] },
    { id: "Q14", c: "C2", q: "vinkelsliber 125", trap: 2, must: ["9176"] },
    { id: "Q15", c: "C3", q: "unbrakonøgle", trap: 3, must: ["9171"] },
    { id: "Q16", c: "C2", q: "monkey wrench", trap: 3, must: ["g:SN"] },
    { id: "Q17", c: "C2", q: "strips sort", trap: 3, must: ["g:KB"] },
    { id: "Q18", c: "C1", q: "zip ties black", trap: 3, must: ["g:KB"] },
    { id: "Q19", c: "C3", q: "allen nøgle", trap: 3, must: ["9171"] },
    { id: "Q20", c: "C1", q: "kuglehane", trap: 4, must: ["g:KH"], may: ["g:KHD"] },
    { id: "Q21", c: "C1", q: "kuglehane 3/4", trap: 4, must: ["9102"], may: ["9106"] },
    { id: "Q22", c: "C1", q: "kabelbinder", trap: 4, must: ["g:KB"], may: ["g:KBH"] },
    { id: "Q23", c: "C3", q: "maskinskrue m8", trap: 4, must: ["g:MS"] },
    { id: "Q24", c: "C1", q: "svensknøgle 250", trap: 4, must: ["9172"] },
    { id: "Q25", c: "C2", q: "kabelbnider sort", trap: 5, must: ["g:KB"] },
    { id: "Q26", c: "C1", q: "manomter", trap: 5, must: ["9126"] },
    { id: "Q27", c: "C3", q: "termsotat hoved", trap: 5, must: ["9127"] },
    { id: "Q28", c: "C1", q: "slangeklemme rustfir 20-32", trap: 5, must: ["9124"] },
    { id: "Q29", c: "C3", q: "kaffemaskine", trap: 6, empty: true },
    { id: "Q30", c: "C2", q: "solcellepanel 400W", trap: 6, empty: true },
    { id: "Q31", c: "C1", q: "coffee machine", trap: 6, empty: true },
    { id: "Q32", c: "C1", q: "radiator thermostat head", trap: 7, must: ["9127"] },
    { id: "Q33", c: "C3", q: "safety glasses", trap: 7, must: ["9197"] },
  ].map((x) => ({ must: [], may: [], never: {}, ...x }));

  // ---------- A small search engine with switchable features ----------
  const STOP = new Set(["in", "x", "til", "med", "for", "the", "of", "og", "and", "pcs", "stk", "mm"]);
  const toks = (s) => s.toLowerCase().replace(/(\d),(\d)/g, "$1.$2").split(/[^a-z0-9æøå/.]+/).map((t) => t.replace(/^\.+|\.+$/g, "")).filter((t) => t && !STOP.has(t));
  const LEX = new Set(("kugle hane gas slange klemme rør tang vand lås hånd vask kabel binder holder installation stik kontakt blind panel " +
    "sekskant nøgle sæt svensk bore hammer klo maskin maskine skrue fransk termostat hoved tryk måler arbejd arbejde handske handsker " +
    "sikkerhed sko sol celle kaffe unbrako vinkel sliber press fitting aftale vare").split(" "));
  // Compound splitting: fewest dictionary parts, each at least 3 letters, optional linking "s" or "e" between parts.
  function split(t) {
    if (t.length < 6 || /\d/.test(t)) return null;
    const n = t.length, best = Array(n + 1).fill(null); best[0] = [];
    for (let i = 0; i < n; i++) {
      if (!best[i]) continue;
      for (let j = i + 3; j <= n; j++) {
        const w = t.slice(i, j); if (!LEX.has(w)) continue;
        for (const link of ["", "s", "e"]) {
          const k = j + link.length; if (k > n || (link && (t.slice(j, k) !== link || k === n))) continue;
          const cand = best[i].concat([w]); if (!best[k] || cand.length < best[k].length) best[k] = cand;
        }
      }
    }
    return best[n] && best[n].length > 1 ? best[n] : null;
  }
  const SUF = ["erne", "ene", "er", "en", "et", "es", "e", "s"];
  const stem = (t) => { if (/\d/.test(t)) return t; for (const s of SUF) if (t.endsWith(s) && t.length - s.length >= 3) return t.slice(0, -s.length); return t; };
  const SYN_GROUPS = [["kugle", "ball"], ["hane", "valve", "ventil"], ["messing", "brass"], ["rør", "pipe"], ["tang", "wrench", "pliers"],
    ["nøgle", "key", "wrench", "spanner"], ["svensk", "adjustable", "monkey"], ["unbrako", "allen", "hex", "sekskant"], ["kabel", "cable"],
    ["binder", "tie"], ["kabelbinder", "strips", "zip"], ["holder", "mount"], ["handske", "glove"], ["arbejd", "work"], ["sikkerhed", "safety"],
    ["sko", "shoe"], ["str", "size"], ["tryk", "pressure"], ["måler", "gauge"], ["termostat", "thermostat"], ["hoved", "head"], ["vandlås", "trap"],
    ["slange", "hose"], ["klemme", "clamp"], ["rustfri", "stainless"], ["skrue", "screw"], ["maskin", "machine"], ["forzinket", "zinc"],
    ["stikkontakt", "socket"], ["hvid", "white"], ["sort", "black"], ["bøjning", "elbow"]];
  // Missing on purpose: no entry for "vinkelsliber" (angle grinder). Dictionary gaps are what the test set should find.
  const SYN = {};
  for (const g of SYN_GROUPS) { const s = g.map(stem); for (const a of s) { SYN[a] = SYN[a] || new Set(); for (const b of s) if (b !== a) SYN[a].add(b); } }
  function osa(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i].concat(Array(b.length).fill(0)));
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  const compact = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const FEATURES = [
    ["pn", "Normalise part numbers (dashes, spaces, supplier prefix)"],
    ["split", "Split Danish compound words"],
    ["syn", "Synonyms and stemming (Danish, English, trade terms)"],
    ["typo", "Typo tolerance"],
    ["typoDigits", "...also on tokens with digits"],
    ["acl", "Filter to the buyer's assortment"],
    ["agree", "Rank the buyer's agreement items first"],
    ["collapse", "Collapse size variants into one result"],
    ["cutoff", "Minimum match: 75% of query terms"],
  ];
  const PRESETS = {
    "Version 1 · keyword": {},
    "Version 2 · NLP + filters": { pn: 1, split: 1, syn: 1, typo: 1, typoDigits: 1, acl: 1, collapse: 1 },
    "Version 3 · tuned": { pn: 1, split: 1, syn: 1, typo: 1, acl: 1, agree: 1, collapse: 1, cutoff: 1 },
  };
  const PRESET_NOTES = {
    "Version 1 · keyword": "Plain keyword search: exact tokens, any term may match, ranked by term weight and then popularity.",
    "Version 2 · NLP + filters": "Adds part number normalisation, compound splitting, synonyms and stemming, typo tolerance on every token, the buyer's assortment filter and variant collapse.",
    "Version 3 · tuned": "Version 2 with typo tolerance limited to words, a minimum match of 75% of query terms, and the buyer's agreement items ranked first.",
  };

  function buildIndex(f) {
    const norm = (t) => (f.syn ? stem(t) : t);
    const docs = ITEMS.map((it) => {
      const set = new Set();
      for (const t of toks(it.en + " " + it.da + " " + it.sku)) { set.add(norm(t)); const p = f.split ? split(t) : null; if (p) p.forEach((x) => set.add(norm(x))); }
      const keys = f.pn ? [compact(it.sku), compact(it.sku.slice(it.sku.indexOf("-") + 1))] : [];
      keys.forEach((k) => set.add(k));
      return { it, set, keys };
    });
    const df = {}; for (const d of docs) for (const t of d.set) df[t] = (df[t] || 0) + 1;
    const idf = (t) => Math.log(1 + ITEMS.length / (df[t] || 1));
    return { docs, idf, norm };
  }
  // A compound counts as one query term: its parts share that term's weight. Best match of one normalised query term against one item: exact 1.0, synonym 0.8, typo 0.6.
  function matchTerm(n, d, f) {
    if (d.set.has(n)) return { t: n, w: 1, how: "exact" };
    if (f.syn && SYN[n]) for (const s of SYN[n]) if (d.set.has(s)) return { t: s, w: 0.8, how: "synonym" };
    if (f.typo && (f.typoDigits || !/\d/.test(n))) {
      const max = n.length >= 8 ? 2 : n.length >= 4 ? 1 : 0;
      if (max) for (const t of d.set) { if (!f.typoDigits && /\d/.test(t)) continue; if (osa(n, t, max) <= max) return { t, w: 0.6, how: "typo" }; }
    }
    return null;
  }
  function search(query, c, f) {
    const ix = buildIndex(f);
    const raw = toks(query);
    const units = raw.map((t) => { const sp = f.split ? split(t) || [] : []; return { t, n: ix.norm(t), raw: sp, parts: sp.map(ix.norm) }; });
    const qKeys = f.pn ? new Set([compact(query)].concat(raw.map(compact))) : new Set();
    const hits = [];
    for (const d of ix.docs) {
      let score = 0, cov = 0; const why = [];
      const direct = d.keys.some((k) => qKeys.has(k));
      for (const u of units) {
        const m = matchTerm(u.n, d, f);
        if (m) { score += m.w * ix.idf(m.t); cov += 1; why.push(u.t + (m.how === "exact" ? "" : ` → ${m.t} (${m.how})`)); continue; }
        if (u.parts.length) {
          let k = 0; const got = [];
          u.parts.forEach((p, pi) => { const mp = matchTerm(p, d, f); if (mp) { k++; score += (0.8 * mp.w * ix.idf(mp.t)) / u.parts.length; got.push(u.raw[pi] + (mp.how === "exact" ? "" : ` → ${mp.t} (${mp.how})`)); } });
          if (k) { cov += k / u.parts.length; why.push(`${u.t} = ${u.raw.join(" + ")}, matched ${got.join(", ")}`); }
        }
      }
      if (direct) { score += 20; cov = units.length; why.unshift("part number match"); }
      if (score <= 0) continue;
      const coverage = units.length ? cov / units.length : 0;
      if (f.acl && !allowed(c, d.it)) continue;
      if (f.cutoff && coverage < 0.75) continue;
      if (f.agree && d.it.only === c) { score += 5; why.push("agreement item for this buyer"); }
      hits.push({ id: d.it.id, score, coverage, why });
    }
    hits.sort((a, b) => b.score - a.score || BY_ID[b.id].pop - BY_ID[a.id].pop || a.id.localeCompare(b.id));
    let out = hits;
    if (f.collapse) { const seen = new Set(); out = hits.filter((h) => { const g = BY_ID[h.id].group; if (seen.has(g)) return false; seen.add(g); return true; }); }
    return out.slice(0, 10);
  }

  // ---------- Scorer ----------
  const entryHit = (e, it) => e === it.id || e === "g:" + it.group;
  const entryName = (e) => (e.startsWith("g:") ? `any size of ${BY_ID[ITEMS.find((it) => "g:" + it.group === e).id].en.replace(/,? ?(size )?[\d/ .]+(in|mm)?$/, "")}` : `${e} ${BY_ID[e] ? BY_ID[e].en : "?"}`);
  function judge(q, ids) {
    const labels = [], credited = new Set(), seenGroup = {};
    let dcg = 0;
    ids.forEach((id, i) => {
      const it = BY_ID[id];
      if (!it) { labels.push({ id, kind: "unknown" }); return; }
      let kind = "none", gain = 0;
      const m = q.must.find((e) => entryHit(e, it)), y = q.may.find((e) => entryHit(e, it));
      if (q.never[id]) kind = "never";
      else if (!allowed(q.c, it)) kind = "forbidden";
      else if (m) { kind = credited.has(m) ? "dup" : "must"; if (!credited.has(m)) { gain = 3; credited.add(m); } }
      else if (y) { kind = credited.has(y) ? "dup" : "may"; if (!credited.has(y)) { gain = 1; credited.add(y); } }
      if (i < 5) { seenGroup[it.group] = (seenGroup[it.group] || 0) + 1; if (seenGroup[it.group] > 1 && kind !== "never" && kind !== "forbidden") kind = "dup"; }
      if (i < 5) dcg += gain / Math.log2(i + 2);
      labels.push({ id, kind });
    });
    const ideal = q.must.map(() => 3).concat(q.may.map(() => 1)).slice(0, 5);
    const idcg = ideal.reduce((a, g, i) => a + g / Math.log2(i + 2), 0);
    const reasons = [];
    const bad = labels.filter((l) => l.kind === "never" || l.kind === "forbidden");
    const top5 = labels.slice(0, 5);
    const useful = top5.some((l) => l.kind === "must" || l.kind === "may");
    if (q.empty) { if (ids.length) reasons.push(`should return nothing, shows ${ids.length} item${ids.length > 1 ? "s" : ""}`); }
    else {
      for (const e of q.must) { const r = ids.findIndex((id) => BY_ID[id] && entryHit(e, BY_ID[id])); if (r < 0 || r > 4) reasons.push(`${entryName(e)} ${r < 0 ? "not shown" : `only at rank ${r + 1}`}`); }
      if (q.first && labels[0] && !q.must.some((e) => entryHit(e, BY_ID[labels[0].id] || {}))) reasons.push("the buyer's agreement item is not ranked first");
      if (labels[0] && !["must", "may"].includes(labels[0].kind) && useful) reasons.push(`first result ${labels[0].id} is not useful for this query`);
      const dups = top5.filter((l) => l.kind === "dup").length; if (dups) reasons.push(`${dups} extra size variant${dups > 1 ? "s" : ""} of a product already shown in the top 5`);
    }
    for (const l of bad) reasons.push(l.kind === "never" ? `shows ${l.id}: ${q.never[l.id]}` : `shows ${l.id}, which ${CUST[q.c].name} may not order`);
    return { labels, ndcg: q.empty ? null : idcg ? dcg / idcg : 0, pass: reasons.length === 0, reasons, badCount: bad.length, useful, empty: q.empty, n: ids.length };
  }
  function scoreRun(rankings) {
    const per = Q.map((q) => ({ q, ids: rankings[q.id] || [], ...judge(q, rankings[q.id] || []) }));
    const ans = per.filter((p) => !p.empty);
    return {
      per, pass: per.filter((p) => p.pass).length,
      ndcg: ans.reduce((a, p) => a + p.ndcg, 0) / ans.length,
      badQ: per.filter((p) => p.badCount).length, badItems: per.reduce((a, p) => a + p.badCount, 0),
      noUseful: ans.filter((p) => !p.useful).length, junk: per.filter((p) => p.empty && p.n).length, nEmpty: per.length - ans.length, nAns: ans.length,
      byTrap: TRAPS.map((_, t) => { const r = per.filter((p) => p.q.trap === t); return { n: r.length, pass: r.filter((p) => p.pass).length }; }),
    };
  }
  const runEngine = (f) => { const r = {}, why = {}; for (const q of Q) { const h = search(q.q, q.c, f); r[q.id] = h.map((x) => x.id); why[q.id] = h; } return { rankings: r, why }; };

  // ---------- UI ----------
  let mode = Object.keys(PRESETS)[2], feats = { ...PRESETS[mode] }, current = null, pasted = null;
  const KIND = { must: ["good", "must"], may: ["info", "may"], never: ["bad", "never"], forbidden: ["bad", "not allowed"], dup: ["warn", "extra variant"], none: ["", "not judged useful"], unknown: ["bad", "unknown id"] };
  function drawTabs() {
    $("rlw-tabs").innerHTML = Object.keys(PRESETS).concat(["Custom switches"], pasted ? ["Pasted ranking"] : []).map((n) => `<button data-n="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    $("rlw-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (PRESETS[mode]) feats = { ...PRESETS[mode] }; run(); }));
    $("rlw-feats").innerHTML = FEATURES.map(([k, l]) => `<label class="small" style="display:flex;gap:6px;align-items:center;margin:2px 0;${k === "typoDigits" ? "padding-left:22px" : ""}"><input type="checkbox" data-k="${k}" ${feats[k] ? "checked" : ""} ${mode === "Pasted ranking" ? "disabled" : ""}> ${esc(l)}</label>`).join("");
    $("rlw-feats").querySelectorAll("input").forEach((x) => (x.onchange = () => { feats[x.dataset.k] = x.checked ? 1 : 0; mode = "Custom switches"; run(); }));
    $("rlw-note").textContent = PRESET_NOTES[mode] || (mode === "Pasted ranking" ? "Your pasted rankings, scored with the same judgements." : "Your own combination of switches.");
  }
  const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="note small">${note}</div></div>`;
  function run() {
    drawTabs();
    const eng = mode === "Pasted ranking" ? { rankings: pasted, why: {} } : runEngine(feats);
    const s = scoreRun(eng.rankings); current = { eng, s };
    $("rlw-stats").innerHTML =
      stat("Queries passed", `${s.pass}<small>/${Q.length}</small>`, "All must-items in the top 5, a useful first result, no extra variants, nothing forbidden.") +
      stat("Relevance at the top", `${s.ndcg.toFixed(2)}<small> nDCG@5</small>`, `Mean over the ${s.nAns} queries that have a right answer. Must = 3, may = 1, a product counts once.`) +
      stat("Forbidden items shown", `${s.badQ}<small> queries · ${s.badItems} items</small>`, "Items this buyer may not order, or judged never, anywhere in the top 10.") +
      stat("No useful result", `${s.noUseful}<small>/${s.nAns}</small>`, "Queries with a right answer but nothing useful in the top 5.") +
      stat("Junk for no-answer queries", `${s.junk}<small>/${s.nEmpty}</small>`, "Queries whose right answer is an empty result, answered with items anyway.") +
      stat("Agreement item first", `${s.per.filter((p) => p.q.first && p.pass).length}<small>/${Q.filter((q) => q.first).length}</small>`, "Queries where the buyer's own agreement item should win, passed.");
    const all = Object.entries(PRESETS).map(([n, f]) => [n, scoreRun(runEngine(f).rankings)]);
    if (!PRESETS[mode]) all.push([mode, s]);
    $("rlw-traps").innerHTML = `<table><tr><th>Trap</th>${all.map(([n]) => `<th>${esc(n.replace(" · ", ": "))}</th>`).join("")}</tr>` +
      TRAPS.map((t, i) => `<tr><td>${t}</td>${all.map(([, r]) => { const b = r.byTrap[i]; const p = b.pass / b.n; return `<td><div class="mono small">${b.pass}/${b.n}</div><div class="bar"><span style="width:${(100 * p).toFixed(0)}%;background:${p === 1 ? "var(--good)" : p >= 0.5 ? "var(--warn)" : "var(--bad)"}"></span></div></td>`; }).join("")}</tr>`).join("") +
      `<tr><td><b>All queries</b></td>${all.map(([, r]) => `<td class="mono"><b>${r.pass}/${Q.length}</b> · nDCG ${r.ndcg.toFixed(2)}</td>`).join("")}</tr></table>`;
    const fails = s.per.filter((p) => !p.pass);
    $("rlw-fails").innerHTML = fails.length ? `<table><tr><th>Query</th><th>Buyer</th><th>Trap</th><th>Why it fails</th></tr>${fails.map((p) => `<tr><td class="mono">${p.q.id} “${esc(p.q.q)}”</td><td>${esc(CUST[p.q.c].name)}</td><td class="small">${TRAPS[p.q.trap]}</td><td class="small">${p.reasons.map(esc).join("<br>")}</td></tr>`).join("")}</table>` : '<p class="note" style="padding:10px">Every query passes.</p>';
    $("rlw-ta").value = JSON.stringify(eng.rankings, null, 0).replace(/\],"/g, '],\n"');
    drawQuery();
  }
  function drawQuery() {
    const q = Q[+$("rlw-q").value || 0]; const p = current.s.per.find((x) => x.q.id === q.id); const why = current.eng.why[q.id] || [];
    const cu = CUST[q.c];
    const judged = q.empty ? "Right answer: no result." : `Must: ${q.must.map(entryName).map(esc).join("; ")}${q.may.length ? `<br>May: ${q.may.map(entryName).map(esc).join("; ")}` : ""}${q.first ? "<br>The buyer's agreement item must be first." : ""}`;
    const nev = Object.entries(q.never).map(([id, r]) => `${id}: ${esc(r)}`).join("<br>");
    $("rlw-qinfo").innerHTML = `<div class="small"><b>${esc(cu.name)}</b>, ${esc(cu.kind)}, ${esc(cu.note)}. Trap: ${TRAPS[q.trap]}.</div><div class="small" style="margin-top:6px">${judged}${nev ? `<br>Never: ${nev}` : ""}</div>
      <div style="margin-top:8px">${p.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span> <span class="small">' + p.reasons.map(esc).join("; ") + "</span>"}${p.ndcg !== null ? ` <span class="pill info">nDCG@5 ${p.ndcg.toFixed(2)}</span>` : ""}</div>`;
    $("rlw-res").innerHTML = p.labels.length ? p.labels.map((l, i) => {
      const it = BY_ID[l.id]; const k = KIND[l.kind]; const w = why.find((h) => h.id === l.id);
      return `<div class="case ${["never", "forbidden", "unknown"].includes(l.kind) ? "fail" : l.kind === "must" ? "pass" : ""}" style="${i === 5 ? "border-top:2px dashed var(--line)" : ""}"><div class="row" style="justify-content:space-between"><span><b>${i + 1}.</b> ${it ? esc(it.en) : esc(l.id)}${it && it.da ? ` <span class="note small">/ ${esc(it.da)}</span>` : ""}</span><span class="pill ${k[0]}">${k[1]}</span></div>
        <div class="meta mono">${it ? `${it.id} · ${esc(it.sku)} · ${CATS[it.cat]}${it.only ? ` · agreement item for ${esc(CUST[it.only].name)}` : ""}` : ""}${w ? ` · score ${w.score.toFixed(2)} · matched ${(100 * w.coverage).toFixed(0)}% of terms: ${esc(w.why.join("; "))}` : ""}</div></div>`;
    }).join("") : `<p class="note">No results.${q.empty ? " That is the right answer here." : ""}</p>`;
  }
  function drawCatalogue() {
    $("rlw-cat").innerHTML = `<p class="small">${Object.entries(CUST).map(([k, c]) => `<b>${k} ${esc(c.name)}</b>: ${esc(c.kind)}, ${esc(c.note)}.`).join(" ")}</p>
      <div class="tablewrap"><table><tr><th>Id</th><th>Part no.</th><th>English name</th><th>Danish name</th><th>Variant group</th><th>Assortment</th></tr>${ITEMS.map((it) => `<tr><td class="mono">${it.id}</td><td class="mono">${esc(it.sku)}</td><td>${esc(it.en)}</td><td>${esc(it.da) || '<span class="note">English only</span>'}</td><td class="mono">${it.group}</td><td class="small">${it.only ? "agreement item, " + esc(CUST[it.only].name) + " only" : it.cat === "GAS" ? "not for " + esc(CUST.C3.name) : "open"}</td></tr>`).join("")}</table></div>`;
  }
  function paste() {
    let r;
    try {
      r = JSON.parse($("rlw-ta").value);
      if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("expected an object like {\"Q01\": [\"9102\", ...], ...}");
      const out = {}; let unknown = 0;
      for (const q of Q) { const v = r[q.id]; out[q.id] = Array.isArray(v) ? v.slice(0, 10).map(String) : []; unknown += out[q.id].filter((id) => !BY_ID[id]).length; }
      pasted = out; mode = "Pasted ranking";
      $("rlw-msg").textContent = `Scored. ${Object.keys(r).filter((k) => !Q.some((q) => q.id === k)).length} unknown query keys ignored, ${unknown} unknown item ids marked.`;
      run();
    } catch (e) { $("rlw-msg").textContent = "Could not read that: " + e.message; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("rlw-q").innerHTML = Q.map((q, i) => `<option value="${i}">${q.id} · ${esc(CUST[q.c].name)} · “${esc(q.q)}” · ${TRAPS[q.trap]}</option>`).join("");
    $("rlw-q").onchange = drawQuery; $("rlw-go").onclick = paste;
    drawCatalogue(); run();
  });
  if (typeof window !== "undefined") window.__rlw = { Q, ITEMS, PRESETS, search, scoreRun, runEngine, split, stem, judge };
})();
