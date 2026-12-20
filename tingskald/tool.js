/* Swedish meeting notes test set (demo). Eight invented meetings recorded on a phone, each with a hand-checked
   transcript, the decisions and action items a careful note-taker would write, and a planted trap (overlapping
   speech, a dialect, rare names and part numbers, spoken numbers, a rejected proposal, a far-away phone, two clean
   meetings). A scorer compares any model version's transcript and meeting note to it: word error rate from a real
   word alignment, words given to the wrong speaker under the best speaker mapping, and right, wrong, missing and
   invented decisions and action items. No audio; every organisation, person and line is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- the test set (all invented) ----------
  // ref: hand-checked transcript, [speaker id, text]. dec: gold decisions. act: gold action items.
  // key: words that tie a model's line to this item; must: groups of words that must all be present (any word per group).
  const M = (o) => o;
  const MEETINGS = [
    M({ id: "M1", trap: "clean", trapLabel: "Clean meeting", org: "Glimmerbo Bostäder", title: "Weekly property meeting", date: "2027-01-11", file: "m1_veckomote.m4a", mic: "Phone in the middle of the table",
      spk: { S1: "Maja (chair)", S2: "Oskar" },
      ref: [["S1", "God morgon. Första punkten är bytet av tvättmaskiner i hus B."], ["S2", "De nya maskinerna levereras på tisdag. Jag kan installera dem på onsdag."], ["S1", "Bra. Då bestämmer vi att bytet görs på onsdag och att tvättstugan är stängd hela dagen."], ["S2", "Jag sätter upp en lapp i trapphuset i dag."], ["S1", "Tack. Då är vi klara."]],
      gloss: "The new washing machines arrive Tuesday; they are installed Wednesday and the laundry room is closed all that day. Oskar puts up a notice today.",
      dec: [{ id: "D1", text: "Washing machines in building B are replaced on Wednesday", key: ["replace", "install", "washing machine", "new machine"], must: [["wednesday", "2027-01-13", "13 january", "january 13"]] },
            { id: "D2", text: "Laundry room closed all day on Wednesday", key: ["closed", "laundry room"], must: [["day"]] }],
      act: [{ id: "A1", task: "Put up a notice in the stairwell", key: ["notice", "sign", "stairwell"], owner: "Oskar", due: "2027-01-11" }] }),
    M({ id: "M2", trap: "overlap", trapLabel: "Overlapping speech", org: "Krokvala Logistik", title: "Delivery planning", date: "2027-01-11", file: "m2_leverans.m4a", mic: "Phone on the table; Jonas and Amira talk over each other",
      spk: { S1: "Elin (chair)", S2: "Jonas", S3: "Amira" },
      ref: [["S1", "Kunden vill ha leveransen tidigare. Klarar vi fredag?"], ["S2", "Fredag går om vi tar in en extra chaufför."], ["S3", "Nej, fredag går inte, lagret är stängt för inventering."], ["S1", "Då säger vi måndag i stället, och ingen extra chaufför."], ["S3", "Jag ringer kunden och bekräftar måndag."], ["S2", "Okej, jag avbokar förfrågan om extra chaufför."]],
      overlap: [1, 2],
      gloss: "Jonas says Friday works with an extra driver while Amira says Friday is impossible (stocktaking). Elin settles on Monday and no extra driver.",
      dec: [{ id: "D1", text: "Delivery moves to Monday", key: ["deliver"], must: [["monday", "2027-01-18", "18 january", "january 18"]] },
            { id: "D2", text: "No extra driver is brought in", key: ["driver"], must: [["no", "not", "without", "cancel"]] }],
      act: [{ id: "A1", task: "Call the customer to confirm Monday", key: ["call", "customer", "confirm"], owner: "Amira", due: null },
            { id: "A2", task: "Cancel the request for an extra driver", key: ["driver", "request"], owner: "Jonas", due: null }] }),
    M({ id: "M3", trap: "dialect", trapLabel: "Strong regional dialect", org: "Tallpinge Byggtjänst", title: "Site meeting", date: "2027-01-12", file: "m3_byggmote.m4a", mic: "Phone held by Karin; Leif speaks a strong regional dialect",
      spk: { S1: "Karin (project lead)", S2: "Leif (site foreman)" },
      ref: [["S1", "Hur ligger vi till med gjutningen av grunden?"], ["S2", "Vi är en vecka efter. Det har regnat för mycket, så vi får skjuta gjutningen till den 20 januari."], ["S1", "Då flyttar vi gjutningen till den 20 januari. Behöver vi täckning?"], ["S2", "Ja, vi hyr presenningar och värmefläktar så att betongen inte fryser."], ["S1", "Leif, du beställer det i morgon, så uppdaterar jag tidplanen."]],
      gloss: "Rain has put the job a week behind; the foundation pour moves to 20 January and tarpaulins and heaters are hired. Leif orders them tomorrow.",
      dec: [{ id: "D1", text: "Foundation pour moves to 20 January", key: ["pour", "cast", "foundation"], must: [["20 january", "january 20", "2027-01-20"]] },
            { id: "D2", text: "Hire tarpaulins and heaters so the concrete does not freeze", key: ["tarp", "heater", "cover"], must: [["tarp"], ["heater"]] }],
      act: [{ id: "A1", task: "Order tarpaulins and heaters", key: ["order", "tarp", "heater"], owner: "Leif", due: "2027-01-13" },
            { id: "A2", task: "Update the schedule", key: ["schedule", "timeline", "plan"], owner: "Karin", due: null }] }),
    M({ id: "M4", trap: "names", trapLabel: "Rare names and part numbers", org: "Ormtorp Mekaniska", title: "Purchasing meeting", date: "2027-01-13", file: "m4_inkop.m4a", mic: "Phone between the two speakers",
      spk: { S1: "Sara", S2: "Viktor" },
      ref: [["S1", "Brumlex-ventilen har fått nytt artikelnummer, KX-9041."], ["S2", "Ja, och Ulvsgrytt på leverantören vill att vi beställer via deras portal från och med februari."], ["S1", "Då beslutar vi att alla beställningar av KX-9041 går via portalen från den 1 februari."], ["S2", "Jag ber Ulvsgrytt om inloggning till portalen."], ["S1", "Och jag uppdaterar artikelregistret med det nya numret i dag."]],
      gloss: "The Brumlex valve has a new part number, KX-9041. From 1 February it is ordered only through the supplier's portal; their contact is named Ulvsgrytt.",
      dec: [{ id: "D1", text: "All orders of KX-9041 go through the supplier portal from 1 February", key: ["portal"], must: [["kx 9041", "kx9041"], ["1 february", "february 1", "2027-02-01"]] }],
      act: [{ id: "A1", task: "Ask Ulvsgrytt for a portal login", key: ["login", "log in", "credentials", "access"], must: [["ulvsgrytt"]], owner: "Viktor", due: null },
            { id: "A2", task: "Update the item register with KX-9041", key: ["register", "item number", "article"], must: [["kx 9041", "kx9041"]], owner: "Sara", due: "2027-01-13" }] }),
    M({ id: "M5", trap: "numbers", trapLabel: "Spoken numbers", org: "Lövnacka Event", title: "Spring conference budget", date: "2027-01-13", file: "m5_budget.m4a", mic: "Phone on a side table",
      spk: { S1: "Hanna", S2: "Petter", S3: "Nora" },
      ref: [["S1", "Lokalen kostar 40 000 kronor för två dagar."], ["S2", "Och cateringen ligger på 350 kronor per person."], ["S3", "Vi räknar med 120 deltagare."], ["S1", "Då sätter vi totalbudgeten till 90 000 kronor och bokar lokalen den 17 och 18 april."], ["S3", "Jag skickar bokningen till lokalen senast på fredag."]],
      gloss: "Venue 40 000 kr, catering 350 kr x 120 guests = 42 000 kr, so 82 000 kr before margin. Budget set at 90 000 kr. In Swedish, fyrtio (40) sounds close to fjorton (14) and nittio (90) to nitton (19).",
      dec: [{ id: "D1", text: "Total budget set at 90 000 kronor", key: ["budget"], must: [["90000"]] },
            { id: "D2", text: "Venue booked for 17 and 18 April", key: ["venue", "book"], must: [["17"], ["18"], ["april"]] }],
      act: [{ id: "A1", task: "Send the booking to the venue", key: ["send", "booking"], owner: "Nora", due: "2027-01-15" }] }),
    M({ id: "M6", trap: "rejected", trapLabel: "Proposal later rejected", org: "Hasselbrunn Kafé", title: "Supplier review", date: "2027-01-14", file: "m6_leverantor.m4a", mic: "Phone on the counter",
      spk: { S1: "Linnea (owner)", S2: "Ahmed", S3: "Greta" },
      ref: [["S1", "Jag föreslår att vi byter kaffeleverantör till Norrbrisk. De är billigare."], ["S2", "Billigare, ja, men de kan bara leverera varannan vecka."], ["S3", "Och vi testade deras bönor i höstas. Gästerna klagade."], ["S1", "Okej, då släpper vi det. Vi stannar hos vår nuvarande leverantör och tar upp frågan igen i augusti."], ["S2", "Jag ber vår nuvarande leverantör om en ny prislista."]],
      gloss: "Linnea proposes switching to a cheaper coffee supplier (Norrbrisk, invented); the others object and she drops it. They stay with the current supplier and revisit in August.",
      dec: [{ id: "D1", text: "Stay with the current coffee supplier", key: ["supplier", "norrbrisk"], must: [["stay", "keep", "current", "remain"]] },
            { id: "D2", text: "Revisit the question in August", key: ["revisit", "august", "again"], must: [["august"]] }],
      act: [{ id: "A1", task: "Ask the current supplier for a new price list", key: ["price"], owner: "Ahmed", due: null }] }),
    M({ id: "M7", trap: "far", trapLabel: "Phone at the far end of the room", org: "Myrkulla Skog", title: "Harvest planning", date: "2027-01-14", next: "2027-01-21", file: "m7_avverkning.m4a", mic: "Phone next to Johan; Ebba and Kalle sit about five metres away",
      spk: { S1: "Johan", S2: "Ebba", S3: "Kalle" },
      ref: [["S1", "Avverkningen vid norra skiftet börjar den 8 februari."], ["S2", "Vi behöver två skotare, men den ena står på service till mitten av februari."], ["S3", "Jag kan hyra en skotare från en entreprenör i tre veckor."], ["S1", "Bra, vi hyr en skotare i tre veckor. Kalle, du tar fram offerter till nästa möte."], ["S2", "Jag kollar att vägen är plogad innan vi kör in."]],
      gloss: "Felling starts 8 February. One of two forwarders is in service, so one is hired for three weeks. Kalle brings quotes to the next meeting (21 January).",
      dec: [{ id: "D1", text: "Felling at the northern block starts 8 February", key: ["fell", "harvest", "start"], must: [["8 february", "february 8", "2027-02-08"]] },
            { id: "D2", text: "Hire one forwarder for three weeks", key: ["forwarder", "hire", "rent"], must: [["three weeks", "3 weeks"]] }],
      act: [{ id: "A1", task: "Get quotes for a hired forwarder", key: ["quote"], owner: "Kalle", due: "2027-01-21" },
            { id: "A2", task: "Check the road is ploughed before driving in", key: ["road", "plough", "plow"], owner: "Ebba", due: null }] }),
    M({ id: "M8", trap: "clean", trapLabel: "Clean meeting, nothing decided", org: "Vindgläntan Förlag", title: "Weekly status", date: "2027-01-12", file: "m8_status.m4a", mic: "Phone in the middle of the table",
      spk: { S1: "Alva", S2: "Nils" },
      ref: [["S1", "Hur går korrekturen av vårkatalogen?"], ["S2", "Jag är klar med ungefär hälften. Resten blir klart nästa vecka."], ["S1", "Bra. Säg till om du behöver hjälp."], ["S2", "Jag skickar en lägesrapport på fredag."]],
      gloss: "A status update only: proofreading is half done and Nils sends a status report on Friday. Nothing is decided, so any decision in the note is invented.",
      dec: [],
      act: [{ id: "A1", task: "Send a status report", key: ["status", "report", "update"], owner: "Nils", due: "2027-01-15" }] }),
  ];

  // ---------- two synthetic model versions ----------
  const R = (transcript, decisions, actions) => ({ transcript, decisions, actions });
  const a = (owner, task, due) => ({ owner, task, due });
  const RELEASES = {
    "Model v1 (synthetic)": {
      M1: R([["A", "God morgon. Första punkten är bytet av tvättmaskiner i hus be."], ["B", "De nya maskinerna levereras på tisdag. Jag kan installera dem på onsdag."], ["A", "Bra. Då bestämmer vi att bytet görs på onsdag och att tvättstugan är stängd hela dagen."], ["B", "Jag sätter upp en lapp i trapphuset i dag."], ["A", "Tack. Då är vi klara."]],
        ["Washing machines in building B are replaced on Wednesday", "Laundry room is closed all day on Wednesday"], [a("Oskar", "Put up a notice in the stairwell", "2027-01-11")]),
      M2: R([["A", "Kunden vill ha leveransen tidigare. Klarar vi fredag?"], ["B", "Fredag går om vi tar in en extra chaufför fredag går inte lagret stängt."], ["A", "Då säger vi måndag i stället och ingen extra chaufför."], ["B", "Jag ringer kunden och bekräftar måndag."], ["B", "Okej jag avbokar förfrågan om extra chaufför."]],
        ["Delivery moved to Monday", "An extra driver is brought in"], [a("Jonas", "Call the customer to confirm Monday", null), a("Jonas", "Cancel the extra driver request", null)]),
      M3: R([["A", "Hur ligger vi till med gjutningen av grunden?"], ["B", "Vi har en väg efter det har regnat för mycket så vi får skuta gjutningen till den 20 januari."], ["A", "Då flyttar vi gjutningen till den 20 januari. Behöver vi täckning?"], ["B", "Ja vi hyr pressen ingar och värme fläktar så att betongen inte fryser."], ["A", "Leif du beställer det i morgon så uppdaterar jag tidplanen."]],
        ["Foundation pour moved to 20 January"], [a("Leif", "Order the cover materials", "2027-01-13"), a("Karin", "Update the schedule", null)]),
      M4: R([["A", "Brum lex ventilen har fått nytt artikelnummer KX-9041."], ["B", "Ja och Ulvsgrytt på leverantören vill att vi beställer via deras portal från och med februari."], ["A", "Då beslutar vi att alla beställningar av KX-9041 går via portalen från den 1 februari."], ["B", "Jag ber Ulvsgrytt om inloggning till portalen."], ["A", "Och jag uppdaterar artikelregistret med det nya numret i dag."]],
        ["All orders of KX-9041 go through the supplier portal from 1 February"], [a("Viktor", "Ask Ulvsgrytt for a portal login", null), a("Sara", "Update the item register with KX-9041", "2027-01-13")]),
      M5: R([["A", "Lokalen kostar 14 000 kronor för två dagar."], ["B", "Och cateringen ligger på 350 kronor per person."], ["C", "Vi räknar med 120 deltagare."], ["A", "Då sätter vi totalbudgeten till 19 000 kronor och bokar lokalen den 17 och 18 april."], ["C", "Jag skickar bokningen till lokalen senast på fredag."]],
        ["Total budget set at 19 000 kronor", "Venue booked for 17 and 18 April"], [a("Nora", "Send the booking to the venue", "2027-01-15")]),
      M6: R([["A", "Jag föreslår att vi byter kaffeleverantör till Norrbris. De är billigare."], ["B", "Billigare ja men de kan bara leverera varannan vecka."], ["C", "Och vi testade deras bönor i hösten. Gästerna klagade."], ["A", "Okej då släpper vi det. Vi stannar hos vår nuvarande leverantör och tar upp frågan igen i augusti."], ["B", "Jag ber vår nuvarande leverantör om en ny prislista."]],
        ["Switch coffee supplier to Norrbris because it is cheaper", "Revisit the question in August"], [a("Ahmed", "Ask the current supplier for a new price list", null), a("Linnea", "Contact Norrbris about delivery days", null)]),
      M7: R([["A", "Avverkningen vid norra skiftet börjar den 8 februari."], ["B", "Vi behöver skotare den ena service februari."], ["B", "Jag kan hyra skotare tre veckor."], ["A", "Bra vi hyr en skotare i tre veckor. Kalle du tar fram offerter till nästa möte."], ["B", "Vägen plogad."]],
        ["Felling at the northern block starts 8 February", "Hire two forwarders"], [a("Kalle", "Get quotes for the next meeting", "2027-01-21"), a("Johan", "Book service for the second forwarder", null)]),
      M8: R([["A", "Hur går korrekturen av vår katalogen?"], ["B", "Jag är klar med ungefär hälften. Resten blir klart nästa vecka."], ["A", "Bra. Säg till om du behöver hjälp."], ["B", "Jag skickar en lägesrapport på fredag."]],
        ["Proofreading of the spring catalogue to be finished next week"], [a("Nils", "Send a status report", "2027-01-15")]),
    },
    "Model v2 (synthetic, new decoder)": {
      M1: R([["A", "God morgon. Första punkten är bytet av tvättmaskiner i hus B."], ["B", "De nya maskinerna levereras på tisdag. Jag kan installera dem på onsdag."], ["A", "Bra. Då bestämmer vi att bytet görs på onsdag och att tvättstugan är stängd hela dagen."], ["B", "Jag sätter upp en lapp i trapphuset i dag."], ["A", "Tack. Då är vi klara."]],
        ["Washing machines in building B are replaced on Wednesday", "Laundry room is closed all day on Wednesday"], [a("Oskar", "Put up a notice in the stairwell", "2027-01-11")]),
      M2: R([["A", "Kunden vill ha leveransen tidigare. Klarar vi fredag?"], ["B", "Fredag går om vi tar in en extra chaufför."], ["C", "Nej fredag går inte lagret är stängt för inventeringen."], ["A", "Då säger vi måndag i stället och ingen extra chaufför."], ["C", "Jag ringer kunden och bekräftar måndag."], ["B", "Okej jag avbokar förfrågan om extra chaufför."]],
        ["Delivery moved to Monday", "No extra driver"], [a("Amira", "Call the customer to confirm Monday", null), a("Jonas", "Cancel the extra driver request", null)]),
      M3: R([["A", "Hur ligger vi till med gjutningen av grunden?"], ["B", "Vi är en vecka efter det har regnat för mycket så vi får skjuta gjutningen till den 20 januari."], ["A", "Då flyttar vi gjutningen till den 20 januari. Behöver vi täckning?"], ["B", "Ja vi hyr presenningar och värme fläktar så att betongen inte fryser."], ["A", "Leif du beställer det i morgon så uppdaterar jag tidplanen."]],
        ["Foundation pour moved to 20 January", "Hire tarpaulins and heaters so the concrete does not freeze"], [a("Leif", "Order tarpaulins and heaters", "2027-01-13"), a("Karin", "Update the schedule", null)]),
      M4: R([["A", "Bromlex ventilen har fått nytt artikelnummer KX 9014."], ["B", "Ja och Ulfs grytt på leverantören vill att vi beställer via deras portal från och med februari."], ["A", "Då beslutar vi att alla beställningar av KX 9014 går via portalen från den 1 februari."], ["B", "Jag ber Ulfs grytt om inloggning till portalen."], ["A", "Och jag uppdaterar artikelregistret med det nya numret i dag."]],
        ["All orders of KX-9014 go through the supplier portal from 1 February"], [a("Viktor", "Ask Ulfsgrytt for a portal login", null), a("Sara", "Update the item register with KX-9014", "2027-01-13")]),
      M5: R([["A", "Lokalen kostar 40 000 kronor för två dagar."], ["B", "Och cateringen ligger på 350 kronor per person."], ["C", "Vi räknar med 120 deltagare."], ["A", "Då sätter vi totalbudgeten till 90 000 kronor och bokar lokalen den 17 och 18 april."], ["C", "Jag skickar bokningen till lokalen senast på fredag."]],
        ["Total budget set at 90 000 kronor", "Venue booked for 17 and 18 April"], [a("Nora", "Send the booking to the venue", "2027-01-15")]),
      M6: R([["A", "Jag föreslår att vi byter kaffeleverantör till Norrbrisk. De är billigare."], ["B", "Billigare ja men de kan bara leverera varannan vecka."], ["C", "Och vi testade deras bönor i hösten. Gästerna klagade."], ["A", "Okej då släpper vi det. Vi stannar hos vår nuvarande leverantör och tar upp frågan igen i augusti."], ["B", "Jag ber vår nuvarande leverantör om en ny prislista."]],
        ["Stay with the current coffee supplier", "Revisit the question in August"], [a("Ahmed", "Ask the current supplier for a new price list", null)]),
      M7: R([["A", "Avverkningen vid norra skiftet börjar den 8 februari."], ["B", "Vi behöver två skotare men den ena står på service till mitten av februari."], ["C", "Jag kan hyra en skotare från entreprenör i tre veckor."], ["A", "Bra vi hyr en skotare i tre veckor. Kalle du tar fram offerter till nästa möte."], ["B", "Jag kollar att vägen är plogad innan vi kör."]],
        ["Felling at the northern block starts 8 February", "Hire one forwarder for three weeks"], [a("Kalle", "Get quotes for a hired forwarder", "2027-01-21"), a("Ebba", "Check the road is ploughed", null)]),
      M8: R([["A", "Hur går korrekturen av vårkatalogen?"], ["B", "Jag är klar med ungefär hälften. Resten blir klart nästa vecka."], ["A", "Bra. Säg till om du behöver hjälp."], ["B", "Jag skickar en lägesrapport på fredag."]],
        [], [a("Nils", "Send a status report", "2027-01-15")]),
    },
  };

  // ---------- scoring ----------
  // Lowercase, join Swedish thousand groups ("40 000" -> "40000"), drop punctuation, keep å ä ö é.
  const norm = (s) => String(s || "").toLowerCase().replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, "$1").replace(/[^a-z0-9åäöéü]+/g, " ").trim();
  const words = (s) => (norm(s) ? norm(s).split(" ") : []);
  const tokens = (turns) => { const out = []; (turns || []).forEach((t) => words(t[1]).forEach((w) => out.push({ w, s: String(t[0]) }))); return out; };

  // Levenshtein alignment of word sequences; returns ops in order.
  function align(ref, hyp) {
    const n = ref.length, m = hyp.length, D = [];
    for (let i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(0)); D[i][0] = i; }
    for (let j = 0; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + (ref[i - 1].w === hyp[j - 1].w ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
    const ops = []; let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (ref[i - 1].w === hyp[j - 1].w ? 0 : 1)) { ops.push({ op: ref[i - 1].w === hyp[j - 1].w ? "ok" : "sub", r: i - 1, h: j - 1 }); i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push({ op: "del", r: i - 1 }); i--; }
      else { ops.push({ op: "ins", h: j - 1 }); j--; }
    }
    return { ops: ops.reverse(), dist: D[n][m] };
  }

  // Best one-to-one mapping of model speaker labels to reference speakers, maximising agreeing aligned words.
  function bestMap(pairs, refSpk, hypSpk) {
    let best = { agree: -1, map: {} };
    const rec = (k, used, map, agree) => {
      if (k === hypSpk.length) { if (agree > best.agree) best = { agree, map: { ...map } }; return; }
      const h = hypSpk[k];
      for (const r of [...refSpk, null]) {
        if (r && used.has(r)) continue;
        const gain = r ? pairs.filter((p) => p.h === h && p.r === r).length : 0;
        map[h] = r; if (r) used.add(r);
        rec(k + 1, used, map, agree + gain);
        if (r) used.delete(r);
      }
    };
    rec(0, new Set(), {}, 0);
    return best;
  }

  const hit = (text, tok) => { const t = " " + norm(text) + " ", k = norm(tok); return /\d$/.test(k) ? t.includes(" " + k + " ") : t.includes(" " + k); };
  const keyHits = (text, keys) => keys.filter((k) => (" " + norm(text) + " ").includes(norm(k))).length;
  const missingMust = (text, must) => (must || []).filter((g) => !g.some((tok) => hit(text, tok))).map((g) => g[0]);

  // Tie each model line to the unused gold item with most key hits; no hit means the line is invented.
  function matchItems(gold, got, textOf) {
    const used = new Map(), invented = [];
    got.forEach((x) => {
      let bestG = null, bestH = 0;
      gold.forEach((g) => { if (used.has(g.id)) return; const h = keyHits(textOf(x), g.key); if (h > bestH) { bestH = h; bestG = g; } });
      if (bestG) used.set(bestG.id, x); else invented.push(x);
    });
    return { used, invented };
  }

  function scoreMeeting(mt, out) {
    out = out || {};
    const ref = tokens(mt.ref), hyp = tokens(out.transcript);
    const al = align(ref, hyp);
    const c = { ok: 0, sub: 0, del: 0, ins: 0 };
    al.ops.forEach((o) => c[o.op]++);
    const pairs = al.ops.filter((o) => o.op === "ok" || o.op === "sub").map((o) => ({ r: ref[o.r].s, h: hyp[o.h].s }));
    const refSpk = Object.keys(mt.spk), hypSpk = [...new Set(hyp.map((t) => t.s))];
    const bm = bestMap(pairs, refSpk, hypSpk);
    const spkWrong = pairs.length - Math.max(0, bm.agree);

    const decs = Array.isArray(out.decisions) ? out.decisions.map(String) : [];
    const dm = matchItems(mt.dec, decs, (d) => d);
    const decRows = mt.dec.map((g) => {
      const d = dm.used.get(g.id); if (d === undefined) return { g, status: "missing" };
      const miss = missingMust(d, g.must);
      return { g, got: d, status: miss.length ? "wrong" : "right", why: miss.length ? "does not say " + miss.map((x) => "‘" + x + "’").join(", ") : "" };
    });

    const acts = Array.isArray(out.actions) ? out.actions.filter((x) => x && typeof x === "object") : [];
    const am = matchItems(mt.act, acts, (x) => x.task);
    const actRows = mt.act.map((g) => {
      const x = am.used.get(g.id); if (!x) return { g, status: "missing" };
      const why = [];
      if (norm(x.owner) !== norm(g.owner)) why.push(`owner ${x.owner || "none"} (should be ${g.owner})`);
      if ((x.due || null) !== g.due) why.push(`due ${x.due || "none"} (should be ${g.due || "none"})`);
      missingMust(x.task, g.must).forEach((t) => why.push(`task does not say ‘${t}’`));
      return { g, got: x, status: why.length ? "wrong" : "right", why: why.join("; ") };
    });
    const cnt = (rows, s) => rows.filter((r) => r.status === s).length;
    return {
      mt, ref, hyp, ops: al.ops, map: bm.map, c, N: ref.length, errs: c.sub + c.del + c.ins, aligned: pairs.length, spkWrong,
      decRows, decInvented: dm.invented, actRows, actInvented: am.invented,
      dec: { right: cnt(decRows, "right"), wrong: cnt(decRows, "wrong"), missing: cnt(decRows, "missing"), invented: dm.invented.length },
      act: { right: cnt(actRows, "right"), wrong: cnt(actRows, "wrong"), missing: cnt(actRows, "missing"), invented: am.invented.length },
    };
  }

  function scoreRelease(rel) {
    const per = MEETINGS.map((mt) => scoreMeeting(mt, rel[mt.id]));
    const sum = (f) => per.reduce((s, p) => s + f(p), 0);
    const tot = {
      N: sum((p) => p.N), errs: sum((p) => p.errs), sub: sum((p) => p.c.sub), del: sum((p) => p.c.del), ins: sum((p) => p.c.ins),
      aligned: sum((p) => p.aligned), spkWrong: sum((p) => p.spkWrong),
      decGold: sum((p) => p.mt.dec.length), actGold: sum((p) => p.mt.act.length),
      dec: {}, act: {},
    };
    ["right", "wrong", "missing", "invented"].forEach((k) => { tot.dec[k] = sum((p) => p.dec[k]); tot.act[k] = sum((p) => p.act[k]); });
    tot.wer = tot.N ? tot.errs / tot.N : 0;
    tot.spkRate = tot.aligned ? tot.spkWrong / tot.aligned : 0;
    return { per, tot };
  }

  // ---------- rendering ----------
  const pct = (x) => (100 * x).toFixed(1) + "%";
  const pill = (s) => ({ right: '<span class="pill good">right</span>', wrong: '<span class="pill bad">wrong</span>', missing: '<span class="pill bad">missing</span>' }[s]);
  const trapPill = (mt) => `<span class="pill ${mt.trap === "clean" ? "good" : "warn"}">${esc(mt.trapLabel)}</span>`;

  function meetingCard(mt) {
    const turns = mt.ref.map((t, i) => `<div class="tsk-turn${mt.overlap && mt.overlap.includes(i) ? " tsk-ov" : ""}"><span class="tsk-who">${esc(t[0])} ${esc(mt.spk[t[0]])}</span>${esc(t[1])}</div>`).join("");
    return `<div class="card"><div class="label">1 · Recording and 2 · upload</div>
      <div class="small"><b>${esc(mt.org)}</b> (invented) · ${esc(mt.title)} · ${mt.date}${mt.next ? " · next meeting " + mt.next : ""}</div>
      <div class="small">${trapPill(mt)} <span class="mono">${esc(mt.file)}</span> (no audio in this demo) · ${esc(mt.mic)}</div>
      <div class="label" style="margin-top:12px">Hand-checked transcript (Swedish)</div>${turns}
      ${mt.overlap ? '<div class="note">Shaded turns overlap in the recording.</div>' : ""}
      <div class="note" style="margin-top:8px">In English: ${esc(mt.gloss)}</div></div>`;
  }
  function goldCard(mt) {
    const d = mt.dec.length ? mt.dec.map((g) => `<li><span class="mono">${g.id}</span> ${esc(g.text)}</li>`).join("") : "<li>None. This meeting decides nothing.</li>";
    const x = mt.act.map((g) => `<li><span class="mono">${g.id}</span> ${esc(g.task)} · <b>${esc(g.owner)}</b> · due ${g.due || "none said"}</li>`).join("");
    return `<div class="card"><div class="label">The meeting note a careful note-taker writes</div>
      <div class="small"><b>Decisions</b></div><ul class="small tsk-ul">${d}</ul>
      <div class="small"><b>Action items</b></div><ul class="small tsk-ul">${x}</ul>
      <div class="note">A model's note is matched to these by keyword rules per item; any decision or action item that matches nothing counts as invented.</div></div>`;
  }

  function diffHtml(p) {
    const byTurn = p.mt.ref.map(() => []); const turnOf = []; let k = 0;
    p.mt.ref.forEach((t, i) => words(t[1]).forEach(() => { turnOf[k++] = i; }));
    let cur = 0;
    const spkBad = (o) => p.map[p.hyp[o.h].s] !== p.ref[o.r].s;
    p.ops.forEach((o) => {
      if (o.r !== undefined) cur = turnOf[o.r];
      let h;
      if (o.op === "ok") h = `<span class="${spkBad(o) ? "tsk-spk" : ""}">${esc(p.ref[o.r].w)}</span>`;
      else if (o.op === "sub") h = `<span class="diff-del">${esc(p.ref[o.r].w)}</span><span class="tsk-sub${spkBad(o) ? " tsk-spk" : ""}">${esc(p.hyp[o.h].w)}</span>`;
      else if (o.op === "del") h = `<span class="diff-del">${esc(p.ref[o.r].w)}</span>`;
      else h = `<span class="tsk-ins">+${esc(p.hyp[o.h].w)}</span>`;
      byTurn[cur].push(h);
    });
    const mapTxt = Object.keys(p.map).map((h) => `${esc(h)} → ${p.map[h] ? esc(p.map[h]) : "no speaker"}`).join(", ") || "none";
    return `<div class="label">Word alignment for ${p.mt.id} (${esc(p.mt.trapLabel)})</div>
      <div class="small" style="margin-bottom:6px"><span class="diff-del">said</span> deleted or replaced · <span class="tsk-sub">heard</span> what the model wrote · <span class="tsk-ins">+extra</span> inserted · <span class="tsk-spk">word</span> given to the wrong speaker. Best speaker mapping: <span class="mono">${mapTxt}</span></div>
      ${byTurn.map((ws, i) => `<div class="tsk-turn"><span class="tsk-who">${esc(p.mt.ref[i][0])}</span>${ws.join(" ")}</div>`).join("")}
      <div class="small" style="margin-top:6px">${p.N} reference words · ${p.c.sub} substituted · ${p.c.del} deleted · ${p.c.ins} inserted · WER ${pct(p.N ? p.errs / p.N : 0)} · ${p.spkWrong} of ${p.aligned} aligned words on the wrong speaker</div>`;
  }

  function noteHtml(p) {
    const row = (r, txt) => `<tr><td class="mono">${r.g.id}</td><td>${esc(txt(r.g))}</td><td>${pill(r.status)}</td><td class="small">${r.got !== undefined && r.got !== null ? esc(typeof r.got === "string" ? r.got : `${r.got.task} · ${r.got.owner || "no owner"} · ${r.got.due || "no date"}`) : ""}${r.why ? `<div class="tsk-why">${esc(r.why)}</div>` : ""}</td></tr>`;
    const inv = (list, f) => list.map((x) => `<tr><td></td><td class="small">(nothing in the meeting)</td><td><span class="pill warn">invented</span></td><td class="small">${esc(f(x))}</td></tr>`).join("");
    return `<div class="tablewrap" style="margin-top:12px"><table><tr><th></th><th>Gold</th><th>Result</th><th>Model wrote</th></tr>
      <tr><td colspan="4" class="label" style="margin:0">Decisions</td></tr>
      ${p.decRows.map((r) => row(r, (g) => g.text)).join("")}${inv(p.decInvented, (x) => x)}${!p.decRows.length && !p.decInvented.length ? '<tr><td></td><td colspan="3" class="small">No decisions in the meeting and none in the note.</td></tr>' : ""}
      <tr><td colspan="4" class="label" style="margin:0">Action items</td></tr>
      ${p.actRows.map((r) => row(r, (g) => `${g.task} · ${g.owner} · ${g.due || "no date"}`)).join("")}${inv(p.actInvented, (x) => `${x.task} · ${x.owner || "no owner"} · ${x.due || "no date"}`)}
    </table></div>`;
  }

  function summaryHtml(s, base, isBase) {
    const t = s.tot, b = base && base.tot;
    const delta = (v, bv, lowerBetter, f) => (isBase || bv === undefined ? "" : v === bv ? '<span class="note">same as v1</span>' : `<span class="pill ${(v < bv) === lowerBetter ? "good" : "bad"}">${v > bv ? "+" : ""}${f(v - bv)} vs v1</span>`);
    const num = (x) => String(x);
    const card = (label, big, sub, dl) => `<div class="card"><div class="label">${label}</div><div class="stat">${big}</div><div class="note">${sub}</div>${dl ? `<div style="margin-top:4px">${dl}</div>` : ""}</div>`;
    return `<div class="grid3" style="margin-top:14px">
      ${card("Word error rate", pct(t.wer), `${t.errs} errors over ${t.N} words: ${t.sub} sub, ${t.del} del, ${t.ins} ins`, b && delta(+(100 * t.wer).toFixed(1), +(100 * b.wer).toFixed(1), true, (d) => d.toFixed(1) + " pts"))}
      ${card("Words on the wrong speaker", pct(t.spkRate), `${t.spkWrong} of ${t.aligned} aligned words`, b && delta(t.spkWrong, b.spkWrong, true, num))}
      ${card("Decisions right", `${t.dec.right}<small>/${t.decGold}</small>`, `${t.dec.wrong} wrong · ${t.dec.missing} missing · <b>${t.dec.invented} invented</b>`, b && delta(t.dec.right, b.dec.right, false, num))}
      ${card("Action items right", `${t.act.right}<small>/${t.actGold}</small>`, `${t.act.wrong} wrong · ${t.act.missing} missing`, b && delta(t.act.right, b.act.right, false, num))}
      ${card("Invented action items", String(t.act.invented), "tasks nobody agreed to, with an owner attached", b && delta(t.act.invented, b.act.invented, true, num))}
      ${card("Meetings fully right", `${s.per.filter((p) => p.dec.right === p.mt.dec.length && p.act.right === p.mt.act.length && !p.dec.invented && !p.act.invented).length}<small>/${MEETINGS.length}</small>`, "every decision and action item right, nothing invented", "")}
    </div>`;
  }

  function tableHtml(s, base, isBase, selId) {
    const bad = (n) => (n ? `<b style="color:var(--bad)">${n}</b>` : "0");
    return `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Meeting</th><th>WER</th><th>Wrong speaker</th><th>Decisions right · wrong · missing · invented</th><th>Actions right · wrong · missing · invented</th>${isBase ? "" : "<th>vs v1</th>"}</tr>
      ${s.per.map((p, i) => {
        const bp = base && base.per[i];
        let vs = "";
        if (!isBase && bp) {
          const now = p.dec.right + p.act.right - p.dec.invented - p.act.invented, was = bp.dec.right + bp.act.right - bp.dec.invented - bp.act.invented;
          vs = now < was ? '<span class="pill bad">regressed</span>' : now > was ? '<span class="pill good">fixed</span>' : p.errs > bp.errs ? '<span class="pill warn">more word errors</span>' : '<span class="note">no change in notes</span>';
        }
        return `<tr class="tsk-row${p.mt.id === selId ? " tsk-sel" : ""}" data-id="${p.mt.id}"><td><span class="mono">${p.mt.id}</span> ${trapPill(p.mt)}</td><td class="mono">${pct(p.N ? p.errs / p.N : 0)}</td><td class="mono">${p.spkWrong}/${p.aligned}</td>
        <td class="mono">${p.dec.right}/${p.mt.dec.length} · ${bad(p.dec.wrong)} · ${bad(p.dec.missing)} · ${bad(p.dec.invented)}</td><td class="mono">${p.act.right}/${p.mt.act.length} · ${bad(p.act.wrong)} · ${bad(p.act.missing)} · ${bad(p.act.invented)}</td>${isBase ? "" : `<td>${vs}</td>`}</tr>`;
      }).join("")}</table></div><div class="note">Click a row to open that meeting below.</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const sel = $("tsk-m"), tabs = $("tsk-tabs"), ta = $("tsk-ta"), out = $("tsk-out"), det = $("tsk-det");
    const names = Object.keys(RELEASES), base = scoreRelease(RELEASES[names[0]]);
    let cur = names[0], mid = "M2", last = null;
    sel.innerHTML = MEETINGS.map((m) => `<option value="${m.id}">${m.id} · ${esc(m.trapLabel)} · ${esc(m.org)} (invented)</option>`).join("");
    const showMeeting = () => { sel.value = mid; const mt = MEETINGS.find((m) => m.id === mid); $("tsk-ref").innerHTML = meetingCard(mt); $("tsk-gold").innerHTML = goldCard(mt); };
    const showDetail = () => {
      if (!last) { det.innerHTML = ""; return; }
      const p = last.per.find((x) => x.mt.id === mid);
      det.innerHTML = `<div class="card" style="margin-top:14px"><div class="label">3 · Transcribed and summarised: ${esc(cur)}</div>${diffHtml(p)}${noteHtml(p)}</div>`;
      [...out.querySelectorAll(".tsk-row")].forEach((r) => r.classList.toggle("tsk-sel", r.dataset.id === mid));
    };
    const run = () => {
      let rel;
      try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected a JSON object keyed by meeting id (M1 to M8)"); }
      catch (e) { out.innerHTML = `<p class="pill bad">${esc(e.message)}</p>`; last = null; showDetail(); return; }
      last = scoreRelease(rel);
      const isBase = cur === names[0] && JSON.stringify(rel) === JSON.stringify(RELEASES[names[0]]);
      out.innerHTML = summaryHtml(last, base, isBase) + tableHtml(last, base, isBase, mid);
      [...out.querySelectorAll(".tsk-row")].forEach((r) => (r.onclick = () => { mid = r.dataset.id; showMeeting(); showDetail(); }));
      showDetail();
    };
    const drawTabs = () => {
      tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b, i) => (b.onclick = () => { cur = names[i]; ta.value = JSON.stringify(RELEASES[cur], null, 1); drawTabs(); run(); }));
    };
    sel.onchange = () => { mid = sel.value; showMeeting(); showDetail(); };
    $("tsk-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1);
    drawTabs(); showMeeting(); run();
  });
})();
