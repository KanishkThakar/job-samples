/* Metadata tagging test set (demo). Synthetic Nordic news and archive items with planted traps, a small concept
   database, two tagging versions that really run in the browser (Analyse, Resolve), and a scorer for correct tags,
   wrong tags and missed main topics on the archive the versions were tuned on and on one they never saw.
   All names, places, firms and articles are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- concept database (invented; ids start with 9) ----------
  const C = [
    { id: "c9101", label: "Maja Tellström (politiker)", type: "person", sv: ["Maja Tellström", "Tellström"], ctx: ["kommun", "budget", "parti", "ordförande", "fullmäktige", "skatt"] },
    { id: "c9102", label: "Maja Tellström (handbollsspelare)", type: "person", sv: ["Maja Tellström", "Tellström"], ctx: ["handboll", "mål", "match", "tränare", "laget", "landslag"] },
    { id: "c9103", label: "Jonas Brevik (forskare)", type: "person", sv: ["Jonas Brevik", "Brevik"], ctx: ["forskare", "studie", "universitet", "forskning"] },
    { id: "c9104", label: "Jonas Brevik (fiskare)", type: "person", sv: ["Jonas Brevik", "Brevik"], ctx: ["fiskare", "fångst", "nät", "båt", "strömming"] },
    { id: "c9201", label: "Ekby (kommun)", type: "place", sv: ["Ekby"], ctx: ["kommun", "byskola", "skolskjuts", "Kvistbacka", "landsbygd"] },
    { id: "c9202", label: "Ekby (stadsdel i Västerhamn)", type: "place", sv: ["Ekby"], ctx: ["stadsdel", "Västerhamn", "spårvagn", "förort"] },
    { id: "c9203", label: "Västerhamn", type: "place", sv: ["Västerhamn"] },
    { id: "c9204", label: "Grånäsby", type: "place", sv: ["Grånäsby"] },
    { id: "c9205", label: "Kvistbacka", type: "place", sv: ["Kvistbacka"] },
    { id: "c9206", label: "Skarvøyvik", type: "place", sv: ["Skarvøyvik"] },
    { id: "c9207", label: "Routalahti", type: "place", sv: ["Routalahti"], fi: ["Routalah"] },
    { id: "c9300", label: "Strömvik Kraft (deprecated)", type: "organisation", sv: ["Strömvik Kraft"], deprecated: "c9301" },
    { id: "c9301", label: "Aurvind", type: "organisation", sv: ["Aurvind"], former: ["Strömvik Kraft"] },
    { id: "c9302", label: "Västerhamns Hamnbolag", type: "organisation", sv: ["Västerhamns Hamnbolag", "Hamnbolaget"] },
    { id: "c9303", label: "Tallmora Trä", type: "organisation", sv: ["Tallmora Trä", "Tallmora"] },
    { id: "c9401", label: "Vindkraft", type: "topic", sv: ["vindkraft", "vindpark"], no: ["vindmølle"], fi: ["tuulivoima", "tuulipuisto"] },
    { id: "c9402", label: "Elpriser", type: "topic", sv: ["elpris", "elräkning"], no: ["strømpris", "strømregning"], fi: ["sähkön hinta", "sähkölasku"] },
    { id: "c9403", label: "Bostadsmarknad", type: "topic", sv: ["bostadspris", "bostadsmarknad", "bostadsrätt"], no: ["boligpris", "boligmarked"], fi: ["asuntomarkkin", "asuntojen hinnat"] },
    { id: "c9404", label: "Kollektivtrafik", type: "topic", sv: ["kollektivtrafik", "busslinje", "spårvagn", "pendeltåg"], no: ["bussrute"], fi: ["joukkoliikenne"], ctx: ["färj", "turlist", "resenär", "avgång", "hållplats"] },
    { id: "c9405", label: "Handboll", type: "topic", sv: ["handboll"], no: ["håndball"], fi: ["käsipallo"] },
    { id: "c9406", label: "Fotboll", type: "topic", sv: ["fotboll"], no: ["fotball"], fi: ["jalkapallo"] },
    { id: "c9407", label: "Skola", type: "topic", sv: ["skola", "byskola", "skolskjuts", "elev"], fi: ["koulu"] },
    { id: "c9408", label: "Kommunbudget", type: "topic", sv: ["kommunbudget", "skattesats", "budgetförslag"], ctx: ["fullmäktige", "budget", "kommunstyrelse"] },
    { id: "c9409", label: "Fiske", type: "topic", sv: ["fiske", "fiskare", "laxfiske", "strömming"], no: ["fisker"], fi: ["kalastus"] },
    { id: "c9410", label: "Hamnar och sjöfart", type: "topic", sv: ["hamn", "sjöfart", "fartyg"], no: ["havn", "skipsfart"], fi: ["satama"] },
  ];
  const BY = Object.fromEntries(C.map((c) => [c.id, c]));

  // ---------- items: archive A = the one both versions were tuned on, archive B = never seen ----------
  // gold: [conceptId, main?]; why: the editor's reasoning.
  const ITEMS = [
    { id: "A01", ar: "A", lang: "sv", traps: ["clean"], title: "Aurvind bygger vindpark vid Grånäsby", text: "Energibolaget Aurvind ska bygga tolv vindkraftverk norr om Grånäsby. Bygget börjar i höst och parken ska vara klar 2028.", gloss: "Energy firm Aurvind will build twelve wind turbines north of Grånäsby. Work starts this autumn; the park should be ready in 2028.", gold: [["c9301", 1], ["c9401", 1], ["c9204", 0]], why: "Plain story: the firm, the subject and the place are all named." },
    { id: "A02", ar: "A", lang: "sv", traps: ["same name"], title: "Tellström vill sänka skatten", text: "Kommunstyrelsens ordförande Maja Tellström presenterade budgeten i fullmäktige i går. Partiet vill sänka skattesatsen med 20 öre.", gloss: "Council leader Maja Tellström presented the budget yesterday. Her party wants to cut the tax rate by 20 öre.", gold: [["c9101", 1], ["c9408", 1]], why: "The politician, not the handball player with the same name: council, budget and party give it away." },
    { id: "A03", ar: "A", lang: "sv", traps: ["same name"], title: "Tellström avgjorde för handbollsdamerna", text: "Maja Tellström gjorde åtta mål när Västerhamn vann med 27–25. Tränaren berömde hela laget efter matchen.", gloss: "Maja Tellström scored eight goals as Västerhamn won 27–25. The coach praised the whole team.", gold: [["c9102", 1], ["c9405", 1], ["c9203", 0]], why: "The handball player. A tagger that always picks the more common Tellström gets this wrong." },
    { id: "A04", ar: "A", lang: "sv", traps: ["renamed company"], title: "Strömvik Kraft-avtalet prövas i tingsrätten", text: "Tingsrätten ska pröva avtalet som Strömvik Kraft skrev med Västerhamns Hamnbolag 2021. Avtalet gäller el till hamnens kranar.", gloss: "A court will review the contract Strömvik Kraft signed with Västerhamns Hamnbolag in 2021, for power to the port's cranes.", gold: [["c9301", 1], ["c9302", 1]], why: "Strömvik Kraft is now Aurvind: tag the live concept, not the deprecated one. The port is only the setting of the contract." },
    { id: "A05", ar: "A", lang: "sv", traps: ["passing mention"], title: "Västerhamn vann derbyt inför fullsatt arena", text: "Västerhamn vann fotbollsderbyt med 2–1 inför 9 000 åskådare. Trots höga elpriser höll kioskerna öppet hela kvällen.", gloss: "Västerhamn won the football derby 2–1 in front of 9,000 fans. Despite high power prices the kiosks stayed open all evening.", gold: [["c9406", 1], ["c9203", 0]], why: "Power prices get one passing line; tagging Elpriser would put a match report on the energy topic page." },
    { id: "A06", ar: "A", lang: "sv", traps: ["missing from vocabulary"], title: "Skärgårdstrafiken får nya färjor", text: "Från maj går färjorna ut till öarna oftare. Den nya turlistan ger resenärerna en avgång varje timme.", gloss: "From May the ferries to the islands run more often. The new timetable gives travellers a departure every hour.", gold: [["c9404", 1]], why: "‘Skärgårdstrafik’ (archipelago ferries) has no concept in this vocabulary; the closest one is Kollektivtrafik, and the term is a candidate for a new concept." },
    { id: "A07", ar: "A", lang: "sv", traps: ["clean"], title: "Bostadspriserna sjunker i Västerhamn", text: "Priset på bostadsrätter i Västerhamn sjönk med fyra procent under hösten. Mäklarna ser fler osålda lägenheter.", gloss: "Flat prices in Västerhamn fell four per cent this autumn. Estate agents see more unsold flats.", gold: [["c9403", 1], ["c9203", 0]], why: "Plain story." },
    { id: "A08", ar: "A", lang: "sv", traps: ["same name"], title: "Spårvagnen till Ekby blir försenad", text: "Den nya spårvagnslinjen mellan centrala Västerhamn och stadsdelen Ekby blir ett år försenad. Skälet är dyrare material.", gloss: "The new tram line between central Västerhamn and the Ekby district will be a year late because materials cost more.", gold: [["c9202", 1], ["c9404", 1], ["c9203", 0]], why: "Ekby the city district, not Ekby the municipality." },
    { id: "A09", ar: "A", lang: "sv", traps: ["same name"], title: "Ekby kommun stänger byskolan i Kvistbacka", text: "Byskolan i Kvistbacka stängs när vårterminen slutar. Eleverna får skolskjuts till Ekby.", gloss: "The village school in Kvistbacka closes at the end of the spring term. Pupils will be bussed to Ekby.", gold: [["c9201", 1], ["c9407", 1], ["c9205", 0]], why: "Ekby the municipality." },
    { id: "A10", ar: "A", lang: "no", traps: ["other Nordic language"], title: "Strømprisen stiger i Skarvøyvik", text: "Strømprisen i Skarvøyvik er doblet siden i fjor. Mange husholdninger får en høyere strømregning i vinter.", gloss: "Power prices in Skarvøyvik have doubled since last year. Many households face a higher bill this winter.", gold: [["c9402", 1], ["c9206", 0]], why: "Norwegian syndicated story: ‘strømpris’ is Elpriser even though no Swedish alias matches." },
    { id: "A11", ar: "A", lang: "sv", ocr: true, traps: ["OCR noise"], title: "Harnnen i Vasterhamn byggs ut", text: "Vasterhamns Harnnbolag ska muddra inloppet sa att storre fartyg kan anlopa harnnen.", gloss: "1994 scan. Västerhamns Hamnbolag will dredge the entrance so larger ships can call at the port.", gold: [["c9302", 1], ["c9410", 1], ["c9203", 0]], why: "OCR read ‘m’ as ‘rn’ and lost å, ä and ö; the editor still sees the port company and the port." },
    { id: "A12", ar: "A", lang: "fi", traps: ["other Nordic language"], title: "Routalahden tuulipuisto valmistuu", text: "Aurvind rakentaa Routalahteen kahdeksan tuulivoimalaa. Työt alkavat keväällä.", gloss: "The Routalahti wind farm is nearly done: Aurvind is building eight turbines there. Work starts in spring.", gold: [["c9301", 0], ["c9401", 1], ["c9207", 0]], why: "Finnish inflects the place name (Routalahden, Routalahteen), so the Swedish alias never matches as written." },
    { id: "A13", ar: "A", lang: "sv", traps: ["same name"], title: "Brevik leder ny studie om laxen", text: "Forskaren Jonas Brevik ska leda en treårig studie av laxfisket i älven.", gloss: "Researcher Jonas Brevik will lead a three-year study of salmon fishing in the river.", gold: [["c9103", 1], ["c9409", 1]], why: "Brevik the researcher." },
    { id: "B01", ar: "B", lang: "sv", ocr: true, traps: ["OCR noise", "renamed company"], title: "Str6mvik Kraft drar ny ledning", text: "Str6mvik Kraft drar en ny kraftledning till Granasby. Ledningen ska vara klar 1988.", gloss: "1987 scan. Strömvik Kraft is building a new power line to Grånäsby, due in 1988.", gold: [["c9301", 1], ["c9204", 0]], why: "OCR read ‘ö’ as ‘6’, a confusion that never appeared in the tuning archive. The firm is today's Aurvind." },
    { id: "B02", ar: "B", lang: "sv", traps: ["same name"], title: "Brevik fick rekordfångst", text: "Fiskaren Jonas Brevik fick 300 kilo strömming i nätet utanför Västerhamn.", gloss: "Fisherman Jonas Brevik caught 300 kilos of herring off Västerhamn.", gold: [["c9104", 1], ["c9409", 1], ["c9203", 0]], why: "Brevik the fisherman, not the researcher." },
    { id: "B03", ar: "B", lang: "fi", traps: ["other Nordic language", "missing from vocabulary"], title: "Asuntokauppa hiljeni Routalahdessa", text: "Routalahdessa myytiin syksyllä vähemmän asuntoja kuin vuotta aiemmin.", gloss: "Fewer homes were sold in Routalahti this autumn than a year earlier.", gold: [["c9403", 1], ["c9207", 0]], why: "‘Asuntokauppa’ (housing sales) is not among the Finnish aliases; an editor still files it under Bostadsmarknad." },
    { id: "B04", ar: "B", lang: "no", traps: ["other Nordic language", "same name"], title: "Tellström signerer for Skarvøyvik", text: "Den svenske håndballspilleren Maja Tellström har signert en toårskontrakt med Skarvøyvik.", gloss: "Swedish handball player Maja Tellström has signed a two-year contract with Skarvøyvik.", gold: [["c9102", 1], ["c9405", 1], ["c9206", 0]], why: "The handball player again, but the context words that told the two apart were all Swedish." },
    { id: "B05", ar: "B", lang: "sv", traps: ["passing mention", "same name"], title: "Julmarknaden i Ekby lockade trots elpriset", text: "Över 3 000 besökare kom till julmarknaden på torget i stadsdelen Ekby. Ljusslingorna lyste som vanligt trots elpriset.", gloss: "Over 3,000 visitors came to the Christmas market in the Ekby district. The lights were on as usual despite power prices.", gold: [["c9202", 1]], why: "Power prices are a passing mention even though they reach the headline." },
    { id: "B06", ar: "B", lang: "sv", traps: ["renamed company"], title: "Ekby Sågverk anställer 40", text: "Ekby Sågverk anställer 40 personer när den nya sågen vid älven startar i vår.", gloss: "Ekby Sågverk will hire 40 people when the new mill by the river opens in spring.", gold: [["c9303", 1], ["c9201", 0]], why: "Ekby Sågverk is today's Tallmora Trä, but the concept record lists no former name: a vocabulary fix, not a tagger fix." },
    { id: "B07", ar: "B", lang: "sv", traps: ["clean"], title: "Ny busslinje till Kvistbacka", text: "Från januari går busslinje 14 mellan Ekby och Kvistbacka fem gånger om dagen.", gloss: "From January bus line 14 runs between Ekby and Kvistbacka five times a day.", gold: [["c9404", 1], ["c9201", 0], ["c9205", 0]], why: "Plain story; Kvistbacka places it in Ekby municipality." },
    { id: "B08", ar: "B", lang: "sv", ocr: true, traps: ["OCR noise", "renamed company"], title: "Forsta vindkraftverket vid Granasby invigt", text: "Det forsta vindkraftverket vid Granasby invigdes i gar av Str0mvik Kraft.", gloss: "1999 scan. The first wind turbine at Grånäsby was opened yesterday by Strömvik Kraft.", gold: [["c9301", 1], ["c9401", 1], ["c9204", 0]], why: "OCR read ‘ö’ as ‘0’ and dropped the dots; the firm is today's Aurvind." },
    { id: "B09", ar: "B", lang: "fi", traps: ["other Nordic language"], title: "Sähkön hinta nousi joulukuussa", text: "Sähkön hinta nousi Routalahdessa joulukuussa, ja moni kotitalous säästää nyt lämmityksessä.", gloss: "Power prices in Routalahti rose in December, and many households are saving on heating.", gold: [["c9402", 1], ["c9207", 0]], why: "Finnish story covered by the Finnish aliases." },
  ];
  const TRAPS = ["clean", "same name", "renamed company", "passing mention", "missing from vocabulary", "OCR noise", "other Nordic language"];

  // ---------- text handling ----------
  const lower = (s) => s.toLocaleLowerCase("sv");
  const fold = (s) => lower(s).replace(/[åäæ]/g, "a").replace(/[öø]/g, "o").replace(/é/g, "e");
  const ocrfix = (s) => s.replace(/rn/g, "m").replace(/1/g, "l").replace(/0/g, "o").replace(/\|/g, "l");
  const toks = (s) => (s.match(/[\p{L}\p{N}|]+/gu) || []);
  function segments(title, text) {
    const sents = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    return [{ w: 3, t: toks(title), where: "headline" }].concat(sents.map((s, i) => ({ w: i === 0 ? 2 : 1, t: toks(s), where: i === 0 ? "first sentence" : "body" })));
  }

  // ---------- the two tagging versions ----------
  const VERSIONS = {
    v1: { name: "v1 · Swedish alias rules", langs: ["sv"], former: false, ocr: false, ctx: false },
    v2: { name: "v2 · context, Nordic aliases, OCR repair", langs: ["sv", "no", "fi"], former: true, ocr: true, ctx: true },
  };
  function aliasIndex(V) {
    const idx = {};
    const add = (a, id) => { const k = lower(a); (idx[k] = idx[k] || []).includes(id) || idx[k].push(id); };
    for (const c of C) {
      if (c.deprecated && V.former) continue; // v2 reaches the live concept through its former names instead
      V.langs.forEach((l) => (c[l] || []).forEach((a) => add(a, c.id)));
      if (V.former) (c.former || []).forEach((a) => add(a, c.id));
    }
    return Object.entries(idx).map(([a, ids]) => ({ a, parts: toks(a).map(lower), ids })).sort((x, y) => y.parts.length - x.parts.length || y.a.length - x.a.length);
  }
  const IDX = { v1: aliasIndex(VERSIONS.v1), v2: aliasIndex(VERSIONS.v2) };
  // token equality: last alias part may be a prefix (Swedish and Finnish endings); v2 can retry on folded, OCR-repaired text.
  function tokMatch(V, tok, part, last) {
    const t = lower(tok); const ok = (x, p) => (last ? x.startsWith(p) : x === p);
    if (ok(t, part)) return "exact";
    if (V.ocr && (ok(fold(t), fold(part)) || ok(fold(ocrfix(t)), fold(part)))) return "repaired";
    return null;
  }
  function ctxHits(V, docToks, stems) {
    const hit = new Set();
    for (const s of stems || []) { const ls = lower(s), fs = fold(s); if (docToks.some((t) => lower(t).startsWith(ls) || (V.ocr && fold(t).startsWith(fs)))) hit.add(s); }
    return hit;
  }
  function tag(vk, title, text) {
    const V = VERSIONS[vk], segs = segments(title, text), docToks = segs.flatMap((s) => s.t);
    const hits = []; // {ids, w, kind, alias, where}
    for (const seg of segs) {
      const used = new Array(seg.t.length).fill(false);
      for (const al of IDX[vk]) {
        for (let i = 0; i + al.parts.length <= seg.t.length; i++) {
          if (used.slice(i, i + al.parts.length).some(Boolean)) continue;
          let kind = "exact";
          for (let k = 0; k < al.parts.length; k++) { const m = tokMatch(V, seg.t[i + k], al.parts[k], k === al.parts.length - 1); if (!m) { kind = null; break; } if (m === "repaired") kind = "repaired"; }
          if (!kind) continue;
          for (let k = 0; k < al.parts.length; k++) used[i + k] = true;
          hits.push({ ids: al.ids, w: seg.w, kind, alias: al.a, where: seg.where, word: seg.t.slice(i, i + al.parts.length).join(" ") });
        }
      }
    }
    const agg = {};
    for (const h of hits) {
      let id = h.ids[0], tie = false;
      if (h.ids.length > 1 && V.ctx) {
        const sc = h.ids.map((x) => ctxHits(V, docToks, BY[x].ctx).size); const best = Math.max(...sc);
        tie = sc.filter((s) => s === best).length > 1; id = h.ids[sc.indexOf(best)];
      }
      if (BY[id].deprecated && V.former) id = BY[id].deprecated;
      const a = (agg[id] = agg[id] || { id, n: 0, score: 0, repaired: false, tie: false, ambiguous: h.ids.length > 1, ev: [] });
      a.n++; a.score += h.w; a.repaired = a.repaired || h.kind === "repaired"; a.tie = a.tie || tie; a.ev.push(`‘${h.word}’ in ${h.where}${h.kind === "repaired" ? " (repaired)" : ""}`);
    }
    if (V.ctx) for (const c of C) {
      if (c.type !== "topic" || !c.ctx) continue;
      const segHits = segs.map((s) => ({ s, n: s.t.filter((t) => c.ctx.some((st) => lower(t).startsWith(lower(st)))).length }));
      const distinct = ctxHits(V, docToks, c.ctx).size; if (distinct < 2) continue;
      const add = segHits.reduce((acc, x) => acc + 0.5 * x.s.w * x.n, 0);
      const a = (agg[c.id] = agg[c.id] || { id: c.id, n: 0, score: 0, repaired: false, tie: false, ambiguous: false, ev: [], viaCtx: true });
      a.score += add; a.ev.push(`${distinct} related words (${[...ctxHits(V, docToks, c.ctx)].join(", ")})`);
    }
    return Object.values(agg).map((a) => {
      let conf;
      if (vk === "v1") conf = 0.9;
      else if (BY[a.id].type === "topic") { conf = 1 - Math.exp(-a.score / 2.5); if (a.viaCtx && a.n === 0) conf *= 0.85; }
      else { conf = Math.min(0.97, 0.8 + 0.05 * (a.n - 1)); if (a.tie) conf *= 0.7; if (a.repaired) conf *= 0.85; }
      return { id: a.id, conf: +conf.toFixed(2), ev: a.ev, tie: a.tie, viaCtx: !!a.viaCtx && a.n === 0 };
    }).sort((x, y) => y.conf - x.conf);
  }

  // ---------- scoring ----------
  const OUT = { v1: {}, v2: {} };
  ITEMS.forEach((it) => { OUT.v1[it.id] = tag("v1", it.title, it.text); OUT.v2[it.id] = tag("v2", it.title, it.text); });
  function scoreItem(it, props, th) {
    const pred = new Set(props.filter((p) => p.conf >= th).map((p) => p.id)), gold = new Set(it.gold.map((g) => g[0]));
    const tp = [...pred].filter((x) => gold.has(x)), fp = [...pred].filter((x) => !gold.has(x)), fn = [...gold].filter((x) => !pred.has(x));
    const missedMain = it.gold.filter((g) => g[1] && !pred.has(g[0])).map((g) => g[0]);
    return { tp, fp, fn, missedMain, ok: !fp.length && !fn.length };
  }
  function score(vk, ar, th) {
    const its = ITEMS.filter((i) => ar === "all" || i.ar === ar); let tp = 0, fp = 0, fn = 0, mm = 0, ok = 0, mains = 0;
    const perTrap = {}; TRAPS.forEach((t) => (perTrap[t] = { n: 0, ok: 0 }));
    for (const it of its) {
      const s = scoreItem(it, OUT[vk][it.id], th); tp += s.tp.length; fp += s.fp.length; fn += s.fn.length; mm += s.missedMain.length; mains += it.gold.filter((g) => g[1]).length; if (s.ok) ok++;
      it.traps.forEach((t) => { perTrap[t].n++; if (s.ok) perTrap[t].ok++; });
    }
    const P = tp + fp ? tp / (tp + fp) : 0, R = tp + fn ? tp / (tp + fn) : 0, F = P + R ? (2 * P * R) / (P + R) : 0;
    return { n: its.length, tp, fp, fn, mm, mains, ok, P, R, F, perTrap };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const pct = (x) => Math.round(100 * x) + "%";
  let th = 0.5, view = "A", onlyBad = false;
  function chart() {
    const W = 560, H = 210, L = 40, B = 28, T = 10, R = 10; const xs = []; for (let t = 0.1; t <= 0.951; t += 0.05) xs.push(+t.toFixed(2));
    const X = (t) => L + ((t - 0.1) / 0.85) * (W - L - R), Y = (f) => T + (1 - f) * (H - T - B);
    const line = (vk, ar, col, dash) => `<polyline fill="none" stroke="${col}" stroke-width="2" ${dash ? 'stroke-dasharray="5 4"' : ""} points="${xs.map((t) => `${X(t).toFixed(1)},${Y(score(vk, ar, t).F).toFixed(1)}`).join(" ")}"/>`;
    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${L}" x2="${W - R}" y1="${Y(f)}" y2="${Y(f)}" stroke="#e6e4dd"/><text x="${L - 6}" y="${Y(f) + 4}" font-size="10" text-anchor="end" fill="#777">${f.toFixed(2)}</text>`).join("");
    const xt = [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => `<text x="${X(t)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#777">${t}</text>`).join("");
    $("imt-chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="F1 against confidence threshold">${grid}${xt}
      ${line("v1", "A", "#9aa0ad", true)}${line("v1", "B", "#c9a227", true)}${line("v2", "A", "#2f5bd3", false)}${line("v2", "B", "#c2410c", false)}
      <line x1="${X(th)}" x2="${X(th)}" y1="${T}" y2="${H - B}" stroke="#15171d" stroke-dasharray="2 3"/></svg>
      <div class="small note"><span style="color:#2f5bd3">━</span> v2 tuning archive · <span style="color:#c2410c">━</span> v2 unseen archive · <span style="color:#9aa0ad">╍</span> v1 tuning · <span style="color:#c9a227">╍</span> v1 unseen · dotted line: current threshold. F1 on the vertical axis, threshold on the horizontal.</div>`;
  }
  function summary() {
    const rows = [["v1", "A"], ["v2", "A"], ["v1", "B"], ["v2", "B"]];
    const lab = { A: "Tuning archive (13 items)", B: "Unseen archive (9 items)" };
    $("imt-sum").innerHTML = `<table><tr><th>Version</th><th>Archive</th><th>Correct tags</th><th>Wrong tags</th><th>Missed tags</th><th>Missed main topics</th><th>Precision</th><th>Recall</th><th>F1</th><th>Items fully right</th></tr>${rows.map(([v, a]) => { const s = score(v, a, th); return `<tr><td><b>${esc(VERSIONS[v].name)}</b></td><td>${lab[a]}</td><td class="mono">${s.tp}</td><td class="mono" style="color:${s.fp ? "var(--bad)" : "inherit"}">${s.fp}</td><td class="mono">${s.fn}</td><td class="mono" style="color:${s.mm ? "var(--bad)" : "inherit"}">${s.mm}/${s.mains}</td><td class="mono">${pct(s.P)}</td><td class="mono">${pct(s.R)}</td><td class="mono"><b>${s.F.toFixed(2)}</b></td><td class="mono">${s.ok}/${s.n}</td></tr>`; }).join("")}</table>`;
    const a2 = score("v2", "A", th), b2 = score("v2", "B", th), a1 = score("v1", "A", th), b1 = score("v1", "B", th);
    $("imt-drop").innerHTML = `At threshold ${th.toFixed(2)}, v2 scores F1 ${a2.F.toFixed(2)} on the archive it was tuned on and ${b2.F.toFixed(2)} on the unseen one (v1: ${a1.F.toFixed(2)} and ${b1.F.toFixed(2)}). The unseen archive brings a new OCR confusion, a Finnish word missing from the aliases, a headline that mentions a topic only in passing, a former company name the vocabulary never recorded, and a same-name person described only in Norwegian.`;
    $("imt-traps").innerHTML = `<table><tr><th>Trap</th><th>v1 tuning</th><th>v2 tuning</th><th>v1 unseen</th><th>v2 unseen</th></tr>${TRAPS.map((t) => `<tr><td>${esc(t)}</td>${rows.map(([v, a]) => { const p = score(v, a, th).perTrap[t]; return `<td>${p.n ? `<span class="pill ${p.ok === p.n ? "good" : p.ok ? "warn" : "bad"}">${p.ok}/${p.n}</span>` : '<span class="note">none</span>'}</td>`; }).join("")}</tr>`).join("")}</table><div class="note small" style="margin-top:4px">Items fully right (no wrong and no missed tag) per trap type; an item can carry two traps.</div>`;
  }
  function itemsView() {
    const list = ITEMS.filter((i) => i.ar === view);
    $("imt-items").innerHTML = list.map((it) => {
      const cols = ["v1", "v2"].map((vk) => {
        const props = OUT[vk][it.id], s = scoreItem(it, props, th), gold = new Set(it.gold.map((g) => g[0]));
        const chips = props.map((p) => { const below = p.conf < th; const cls = below ? "" : gold.has(p.id) ? "good" : "bad"; return `<div class="small" style="margin:3px 0"><span class="pill ${cls}" style="${below ? "background:#eeece6;color:#888" : ""}">${esc(BY[p.id].label)} · ${p.conf.toFixed(2)}</span> <span class="note">${below ? "below threshold" : gold.has(p.id) ? "correct" : "wrong"}${p.tie ? ", context tie" : ""}${p.viaCtx ? ", via related words" : ""}: ${esc(p.ev.join("; "))}</span></div>`; }).join("") || '<div class="note small">no concepts proposed</div>';
        const miss = s.fn.map((id) => `<span class="pill warn">missed: ${esc(BY[id].label)}${it.gold.find((g) => g[0] === id)[1] ? " (main)" : ""}</span>`).join(" ");
        return { vk, ok: s.ok, html: `<div><div class="label">${esc(VERSIONS[vk].name)} ${s.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</div>${chips}${miss ? `<div style="margin-top:4px">${miss}</div>` : ""}</div>` };
      });
      if (onlyBad && cols.every((c) => c.ok)) return "";
      return `<div class="case ${cols[1].ok ? "pass" : "fail"}"><div class="meta">${it.id} · ${{ sv: "Swedish", no: "Norwegian", fi: "Finnish" }[it.lang]}${it.ocr ? " · scanned (OCR)" : ""} · ${it.traps.map(esc).join(", ")}</div>
        <div><b>${esc(it.title)}</b></div><div class="small">${esc(it.text)}</div><div class="note small">Gloss: ${esc(it.gloss)}</div>
        <div class="small" style="margin-top:6px">Editor's tags: ${it.gold.map((g) => `<span class="pill info">${esc(BY[g[0]].label)}${g[1] ? " · main" : ""}</span>`).join(" ")}</div><div class="note small">Why: ${esc(it.why)}</div>
        <div class="grid2" style="margin-top:8px">${cols.map((c) => c.html).join("")}</div></div>`;
    }).join("") || '<div class="note">Both versions get every item in this archive right at this threshold.</div>';
  }
  function tryOwn() {
    const lines = $("imt-own").value.split("\n"); const title = lines[0] || "", text = lines.slice(1).join(" ").trim();
    const payload = (vk) => ({ version: vk, concepts: tag(vk, title, text).filter((p) => p.conf >= th).map((p) => ({ id: p.id, label: BY[p.id].label, type: BY[p.id].type, confidence: p.conf })) });
    $("imt-own-out").textContent = JSON.stringify([payload("v1"), payload("v2")], null, 1);
  }
  function renderAll() { $("imt-th-v").textContent = th.toFixed(2); summary(); chart(); itemsView(); tryOwn(); }
  function init() {
    $("imt-db").innerHTML = `<table><tr><th>Id</th><th>Concept</th><th>Type</th><th>Aliases (sv · no · fi)</th><th>Former names / status</th><th>Context words (v2)</th></tr>${C.map((c) => `<tr><td class="mono small">${c.id}</td><td>${esc(c.label)}</td><td class="small">${c.type}</td><td class="small">${esc((c.sv || []).join(", "))}${c.no ? " · " + esc(c.no.join(", ")) : ""}${c.fi ? " · " + esc(c.fi.join(", ")) : ""}</td><td class="small">${c.deprecated ? "deprecated, replaced by " + c.deprecated : esc((c.former || []).join(", "))}</td><td class="small">${esc((c.ctx || []).join(", "))}</td></tr>`).join("")}</table>`;
    $("imt-th").oninput = (e) => { th = +e.target.value; renderAll(); };
    $("imt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { view = b.dataset.ar; $("imt-tabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); itemsView(); }));
    $("imt-bad").onchange = (e) => { onlyBad = e.target.checked; itemsView(); };
    $("imt-own").value = "Tellström öppnar ny busslinje i Ekby\nKommunstyrelsens ordförande Maja Tellström invigde busslinje 9 till Kvistbacka. Resenärerna får en avgång varje halvtimme.";
    $("imt-own").oninput = tryOwn;
    renderAll();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
