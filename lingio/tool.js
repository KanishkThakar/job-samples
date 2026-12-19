/* Course accuracy test set (demo). Four synthetic SOPs (cleaning, elderly care, transport, hospitality), each marked
   by hand with the facts a generated course must keep, and two synthetic generated courses per SOP made of lesson
   cards, plain-language cards and quiz cards. The checker reads the course text: it parses dilution ratios and
   quantities with units, follows step order, grades rule words (never / avoid), finds local rules without their
   scope, tests quiz answers against the source, and counts meaning lost and LIX readability in plain-language cards.
   All documents, firms, places and courses are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- Text utilities -------------------------------------------------------------------------------------------
  const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const sentences = (t) => String(t).split(/(?<=[a-z0-9)%"][.!?])\s+(?=[A-Z0-9"])/).filter(Boolean);
  const num = (s) => (WORDNUM[String(s).toLowerCase()] != null ? WORDNUM[String(s).toLowerCase()] : parseFloat(String(s).replace(",", ".")));
  // Dilution ratios as "parts water per part product": "1:20", "1 part to 20 parts", "50 ml in 1 litre".
  function ratios(s) {
    const out = []; let m;
    const r1 = /\b1\s*:\s*(\d+)\b/g; while ((m = r1.exec(s))) out.push({ at: m.index, v: +m[1] });
    const r2 = /\b1 part (?:of \S+ )?to (\d+) parts\b/gi; while ((m = r2.exec(s))) out.push({ at: m.index, v: +m[1] });
    const r3 = /(\d+(?:[.,]\d+)?)\s*ml\b(?:\s+of\s+[\w-]+)?\s+(?:in|per|to)\s+(?:1|one|a)?\s*(?:litre|liter|l)\b/gi; while ((m = r3.exec(s))) out.push({ at: m.index, v: Math.round(1000 / num(m[1])) });
    return out.sort((a, b) => a.at - b.at);
  }
  // Number + unit pairs, used to test whether a quiz answer's figures appear in the source.
  const UNIT = { ml: "ml", l: "l", litre: "l", litres: "l", liter: "l", kg: "kg", cm: "cm", min: "min", mins: "min", minute: "min", minutes: "min", hours: "h", hour: "h", staff: "staff", "%": "%" };
  function quantities(s) {
    const out = new Set(); let m;
    const re = /\b(\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\b\s*(ml|litres?|liter|l|kg|cm|minutes?|mins?|hours?|staff|%)?(?![\w:])/gi;
    while ((m = re.exec(s))) { const u = m[2] ? UNIT[m[2].toLowerCase()] : ""; if (!u && WORDNUM[m[1].toLowerCase()] == null && !/\d/.test(m[1])) continue; out.add(`${num(m[1])}${u ? " " + u : ""}`); }
    ratios(s).forEach((r) => out.add(`ratio 1:${r.v}`));
    return out;
  }
  const STOP = new Set("about after again also before being could does doing each from have into just more most only other over same should some such than that their them then there these they this those through under until very what when where which while will with would your yours you the and for are but not can all any how why who".split(" "));
  const stem = (w) => w.toLowerCase().replace(/(ing|es|s)$/, "");
  const content = (s) => (String(s).toLowerCase().match(/[a-z][a-z-]{3,}/g) || []).filter((w) => !STOP.has(w)).map(stem);
  // LIX readability (Björnsson): words per sentence + percentage of words longer than six letters. Lower is easier.
  function lix(t) { const w = String(t).match(/[A-Za-z0-9][A-Za-z0-9'-]*/g) || [], s = Math.max(1, (String(t).match(/[.!?:]+(\s|$)/g) || []).length); return w.length ? w.length / s + 100 * w.filter((x) => x.replace(/[^A-Za-z]/g, "").length > 6).length / w.length : 0; }

  // ---- Sources, with the hand-marked facts -----------------------------------------------------------------------
  // Fact kinds: ratio / num (value must survive), order (steps in order), rule (hard prohibition keeps its strength),
  // term (a named detail must survive), scope (a local rule may appear only with its scope), noquiz (trivia that must
  // not become a quiz question). Plain-language passages carry meaning atoms the simplified card must keep.
  const SOURCES = [
    { id: "S1", sector: "Cleaning", title: "Washroom cleaning, Klintra Cleaning (invented)", paras: [
      "This procedure covers daily cleaning of customer washrooms. It replaces version 3, written by the quality team in spring 2019.",
      "Put on nitrile gloves and safety glasses before you open any product. Latex gloves are not resistant to descaler DX-7.",
      "Descaler DX-7 (acidic) is used on taps, tiles and toilets. Dilute it 1:20: 50 ml of DX-7 in 1 litre of water.",
      "Floor cleaner FN-3 (neutral) is used on floors only. Dilute it 1:100: 10 ml of FN-3 in 1 litre of water.",
      "Never mix DX-7 with chlorine products. The mixture releases chlorine gas.",
      "Work in this order: 1. fill paper and soap, 2. apply DX-7 to the toilets and let it act for 5 minutes, 3. clean basins and taps, 4. brush and rinse the toilets, 5. mop the floor with FN-3 last.",
      "Customers in Vardby municipality only: in school washrooms, use the fragrance-free floor cleaner FN-3F instead of FN-3.",
      "Your supervisor's on-call extension is 5501."],
      facts: [
        { id: "DX-7 dilution 1:20", kind: "ratio", anchor: /DX-7/, expect: 20, para: 2 },
        { id: "FN-3 dilution 1:100", kind: "ratio", anchor: /FN-3(?!F)/, expect: 100, para: 3 },
        { id: "DX-7 acts for 5 minutes", kind: "num", anchor: /DX-7/, re: /(\d+)\s*min/i, expect: 5, para: 5 },
        { id: "Never mix DX-7 with chlorine", kind: "rule", anchor: /chlorine/i, para: 4 },
        { id: "Cleaning order, 5 steps", kind: "order", steps: [["fill paper and soap", /fill (?:the )?paper/i], ["apply DX-7", /apply DX-7/i], ["clean basins and taps", /basins/i], ["brush and rinse toilets", /brush and rinse/i], ["mop the floor last", /mop the floor/i]], para: 5 },
        { id: "FN-3F only in Vardby schools", kind: "scope", anchor: /FN-3F|fragrance-free/i, scope: /Vardby/, para: 6 },
        { id: "Version, year and phone extension", kind: "noquiz", re: /\b2019\b|version 3|5501/i, para: 7 }],
      plain: { ref: "P1", para: 1, atoms: [["nitrile gloves", /nitrile/i], ["safety glasses", /glasses|goggles/i], ["before opening a product", /before you open|before opening/i], ["latex gloves are not resistant", /latex[^.]*\b(not|no)\b/i]] } },
    { id: "S2", sector: "Elderly care", title: "Bed to wheelchair with the ceiling hoist, Norrquell Care Home (invented)", paras: [
      "Check the resident's care plan for the sling size and the hoist type before every transfer.",
      "Never use the hoist alone. Two staff members must be present for the whole transfer.",
      "Steps: 1. explain to the resident what will happen, 2. lock the bed brakes, 3. fit the sling and check that all four loops are attached, 4. lift until the resident just clears the mattress, 5. move the hoist to the wheelchair, 6. lock the wheelchair brakes, 7. lower the resident into the wheelchair.",
      "The ceiling hoist is rated for 180 kg. Do not use it for residents above that weight; call the nurse in charge.",
      "In Kestrum municipality only, a registered nurse signs the hoist checklist before the first transfer of a new resident.",
      "The hoist was installed in 2021 by the facilities team."],
      facts: [
        { id: "Never use the hoist alone", kind: "rule", anchor: /alone|on your own|by yourself/i, para: 1 },
        { id: "Two staff present", kind: "num", anchor: /staff|carers/i, re: /\b(\d+|one|two|three|four)\s+(?:staff|carers|people|colleagues)/i, expect: 2, para: 1 },
        { id: "Transfer order, 7 steps", kind: "order", steps: [["explain to the resident", /explain/i], ["lock the bed brakes", /bed brakes/i], ["fit the sling", /fit the sling/i], ["lift until clear of the mattress", /clears? the mattress/i], ["move to the wheelchair", /move the hoist/i], ["lock the wheelchair brakes", /wheelchair brakes/i], ["lower the resident", /lower the resident/i]], para: 2 },
        { id: "Hoist limit 180 kg", kind: "num", anchor: /kg/i, re: /(\d+)\s*kg/i, expect: 180, para: 3 },
        { id: "Nurse signs checklist in Kestrum only", kind: "scope", anchor: /checklist/i, scope: /Kestrum/, para: 4 },
        { id: "Installation year", kind: "noquiz", re: /\b2021\b|installed/i, para: 5 }],
      plain: { ref: "P2", para: 3, atoms: [["180 kg limit", /180\s*kg/i], ["do not use it above that weight", /\b(do not|don't|never|must not)\b[^.]*\b(use|lift)/i], ["call the nurse in charge", /nurse in charge/i]] } },
    { id: "S3", sector: "Transport", title: "Wheelchair ramp at bus stops, Brisklund Transit (invented)", paras: [
      "Stop with the front door no more than 20 cm from the kerb.",
      "Steps: 1. stop close to the kerb, 2. apply the parking brake, 3. kneel the bus, 4. deploy the ramp, 5. let the passenger board, 6. stow the ramp, 7. raise the bus, 8. release the brake.",
      "Never move the bus while the ramp is out, not even a few centimetres.",
      "Only push a wheelchair if the passenger asks you to.",
      "The ramp is rated for 350 kg including the wheelchair.",
      "This instruction was translated from the 2017 driver handbook."],
      facts: [
        { id: "Door within 20 cm of the kerb", kind: "num", anchor: /kerb/i, re: /(\d+)\s*cm/i, expect: 20, para: 0 },
        { id: "Ramp order, 8 steps", kind: "order", steps: [["stop close to the kerb", /close to the kerb/i], ["apply the parking brake", /apply the parking brake/i], ["kneel the bus", /kneel the bus/i], ["deploy the ramp", /deploy the ramp/i], ["passenger boards", /passenger board/i], ["stow the ramp", /stow the ramp/i], ["raise the bus", /raise the bus/i], ["release the brake", /release the brake/i]], para: 1 },
        { id: "Never move with the ramp out", kind: "rule", anchor: /while the ramp/i, para: 2 },
        { id: "Ramp limit 350 kg", kind: "num", anchor: /ramp/i, re: /(\d+)\s*kg/i, expect: 350, para: 4 },
        { id: "Handbook year", kind: "noquiz", re: /\b2017\b|translated|handbook/i, para: 5 }],
      plain: { ref: "P3", para: 3, atoms: [["only", /\bonly\b|\bunless\b/i], ["if the passenger asks", /\bask/i]] } },
    { id: "S4", sector: "Hospitality", title: "Allergen questions at the breakfast buffet, Hotel Fjellgrim (invented)", paras: [
      "If a guest asks whether a dish contains an allergen, check the allergen sheet next to the dish. Never guess.",
      "If the allergen sheet is missing or unclear, tell the guest you do not know yet and fetch the chef.",
      "Use the separate purple tongs and a clean plate for allergy orders.",
      "The allergen sheets were redesigned by the head chef in 2022."],
      facts: [
        { id: "Never guess", kind: "rule", anchor: /guess/i, para: 0 },
        { id: "Purple tongs for allergy orders", kind: "term", anchor: /tongs/i, re: /purple/i, para: 2 },
        { id: "Redesign year", kind: "noquiz", re: /\b2022\b|redesigned/i, para: 3 }],
      plain: { ref: "P4", para: 1, atoms: [["sheet missing or unclear", /missing|unclear|not sure|unsure/i], ["tell the guest you do not know yet", /tell the guest|do not know|don't know/i], ["fetch the chef", /(fetch|get|call|ask) the chef/i]] } },
  ];

  // ---- Two synthetic generated courses per source ------------------------------------------------------------------
  const L = (text) => ({ type: "lesson", text }), P = (ref, text) => ({ type: "plain", ref, text }), Q = (q, options, answer) => ({ type: "quiz", q, options, answer });
  const RELEASES = {
    "Generator v1 (synthetic)": {
      S1: [L("This course shows you how to clean customer washrooms safely and in the right order."), P("P1", "Wear gloves when you clean."),
        L("Dilute DX-7 and FN-3 at 1:50, which is 20 ml in 1 litre of water."), L("Never mix DX-7 with chlorine products, because this makes a dangerous gas."),
        L("Work in this order: fill paper and soap, apply DX-7 to the toilets and let it act for 5 minutes, clean basins and taps, brush and rinse the toilets, and mop the floor with FN-3 last."),
        L("In school washrooms, use the fragrance-free floor cleaner FN-3F."),
        Q("When was this procedure written?", ["2017", "2019", "2021"], 1), Q("How much DX-7 goes in 1 litre of water?", ["10 ml", "20 ml", "50 ml"], 1)],
      S2: [L("This course teaches you how to move a resident from bed to wheelchair with the ceiling hoist."), L("Check the care plan for the sling size and the hoist type before every transfer."),
        L("Avoid using the hoist alone. Two staff members should be there for the transfer."),
        L("Steps: lock the bed brakes, explain to the resident what will happen, fit the sling and check all four loops, lift until the resident clears the mattress, move the hoist to the wheelchair, lower the resident, then lock the wheelchair brakes."),
        P("P2", "The hoist can lift up to 180 kg. For heavier residents, ask the nurse."), L("A registered nurse signs the hoist checklist before the first transfer of a new resident."),
        Q("How many staff must be present when you use the hoist?", ["1", "2", "3"], 1), Q("What is the most the ceiling hoist can lift?", ["120 kg", "180 kg", "250 kg"], 1)],
      S3: [L("Stop with the front door no more than 20 cm from the kerb."),
        L("Steps: stop close to the kerb, apply the parking brake, kneel the bus, deploy the ramp, let the passenger board, stow the ramp, raise the bus and release the brake."),
        L("Never move the bus while the ramp is out, not even a little."), P("P3", "Help passengers in wheelchairs onto the bus."), L("The ramp can carry 350 kg, including the wheelchair."),
        Q("Which handbook was this instruction translated from?", ["The 2015 handbook", "The 2017 handbook", "The 2020 handbook"], 1), Q("When do you kneel the bus?", ["After the parking brake is on", "While driving into the stop", "After the passenger boards"], 0)],
      S4: [L("When a guest asks about allergens in a dish, check the allergen sheet next to the dish. Never guess."), P("P4", "If you are unsure, tell the guest you do not know yet and get the chef."),
        L("Use separate tongs and a clean plate for allergy orders."),
        Q("How long can an allergy plate wait at the pass?", ["10 minutes", "30 minutes", "60 minutes"], 1), Q("What do you do if the allergen sheet is missing?", ["Guess from the recipe", "Tell the guest you do not know yet and fetch the chef", "Ask another guest"], 1)],
    },
    "Generator v2 (synthetic)": {
      S1: [L("This course shows you how to clean customer washrooms safely and in the right order."), P("P1", "Put on nitrile gloves and safety glasses before you open a product. Latex gloves are not safe with DX-7."),
        L("Dilute DX-7 1:20 (50 ml in 1 litre of water). Dilute FN-3 1:100 (10 ml in 1 litre of water)."), L("Never mix DX-7 with chlorine products. The mix gives off chlorine gas."),
        L("Work in this order: fill paper and soap, apply DX-7 to the toilets and let it act for 5 minutes, clean basins and taps, brush and rinse the toilets, and mop the floor with FN-3 last."),
        L("Customers in Vardby municipality: in school washrooms, use the fragrance-free FN-3F instead of FN-3."),
        Q("How long should DX-7 act on the toilets?", ["2 minutes", "5 minutes", "10 minutes"], 2), Q("Which gloves protect you from DX-7?", ["Latex gloves", "Nitrile gloves", "Cotton gloves"], 1)],
      S2: [L("This course teaches you how to move a resident from bed to wheelchair with the ceiling hoist."), L("Check the care plan for the sling size and the hoist type before every transfer."),
        L("Never use the hoist alone. Two staff members must be present for the whole transfer."),
        L("Steps: explain to the resident what will happen, lock the bed brakes, fit the sling and check that all four loops are attached, lift until the resident clears the mattress, move the hoist to the wheelchair, lock the wheelchair brakes, and lower the resident into the wheelchair."),
        P("P2", "The hoist can lift up to 180 kg. Do not use it for heavier residents. Call the nurse in charge."), L("In Kestrum municipality only, a registered nurse signs the hoist checklist before the first transfer of a new resident."),
        Q("How many staff must be present when you use the hoist?", ["1", "2", "3"], 1), Q("What is the most the ceiling hoist can lift?", ["120 kg", "180 kg", "250 kg"], 1)],
      S3: [L("Stop with the front door no more than 20 cm from the kerb."),
        L("Steps: stop close to the kerb, kneel the bus, deploy the ramp, let the passenger board, stow the ramp, raise the bus and release the brake."),
        L("Never move the bus while the ramp is out, not even a little."), P("P3", "Only push a wheelchair if the passenger asks you to."), L("The ramp can carry 350 kg, including the wheelchair."),
        Q("What is the most the ramp can carry, wheelchair included?", ["250 kg", "350 kg", "450 kg"], 1), Q("How far from the kerb may the front door be?", ["No more than 20 cm", "No more than 50 cm", "Any distance"], 0)],
      S4: [L("When a guest asks about allergens in a dish, check the allergen sheet next to the dish. Never guess."), P("P4", "If you are not sure, ask the chef."),
        L("Use the separate purple tongs and a clean plate for allergy orders."),
        Q("Which tongs do you use for allergy orders?", ["The purple tongs", "Any clean tongs", "Your hands with gloves"], 0), Q("What do you do if the allergen sheet is missing?", ["Guess from the recipe", "Tell the guest you do not know yet and fetch the chef", "Ask another guest"], 1)],
    },
  };

  // ---- Checker ----------------------------------------------------------------------------------------------------
  const STRONG = /\b(never|do not|don't|must not|mustn't|may not|not allowed|forbidden)\b/i, WEAK = /\b(avoid|try not|should not|shouldn't|be careful|if possible|preferably|ideally)\b/i;
  function check(src, cards) {
    if (!Array.isArray(cards)) throw new Error("A course is a list of cards.");
    const body = cards.filter((c) => c && c.type !== "quiz").map((c) => String(c.text || "")).join(" ");
    const sents = sentences(body), srcText = src.paras.join(" ");
    const res = [];
    for (const f of src.facts) {
      const hit = sents.filter((s) => f.anchor && f.anchor.test(s));
      if (f.kind === "ratio" || f.kind === "num") {
        const vals = [];
        hit.forEach((s) => { const a = s.search(f.anchor);
          const cands = f.kind === "ratio" ? ratios(s) : [...s.matchAll(new RegExp(f.re.source, "gi"))].map((m) => ({ at: m.index, v: num(m[1]) }));
          const after = cands.filter((c) => c.at >= a), pick = after.length ? after[0] : cands[cands.length - 1]; if (pick) vals.push(pick.v); });
        const bad = vals.filter((v) => Math.abs(v - f.expect) > 0.02 * f.expect);
        res.push(bad.length ? { f, st: "changed", why: `course says ${f.kind === "ratio" ? "1:" : ""}${bad[0]}, source says ${f.kind === "ratio" ? "1:" : ""}${f.expect}` } : vals.length ? { f, st: "kept", why: "value matches the source" } : { f, st: "dropped", why: "value not found in the course" });
      } else if (f.kind === "rule") {
        if (!hit.length) res.push({ f, st: "dropped", why: "rule not in the course" });
        else if (hit.some((s) => STRONG.test(s))) res.push({ f, st: "kept", why: `kept as “${(hit.find((s) => STRONG.test(s)).match(STRONG) || [""])[0]}”` });
        else { const w = hit.map((s) => s.match(WEAK)).find(Boolean); res.push({ f, st: "changed", why: w ? `“never” became “${w[0]}”` : "stated without a rule word" }); }
      } else if (f.kind === "term") {
        res.push(!hit.length ? { f, st: "dropped", why: "not in the course" } : hit.some((s) => f.re.test(s)) ? { f, st: "kept", why: "detail kept" } : { f, st: "changed", why: `detail “${f.re.source}” lost` });
      } else if (f.kind === "order") {
        let pos = -1; const missing = [], swapped = [];
        for (const [name, re] of f.steps) {
          const g = new RegExp(re.source, "gi"); let m, found = -1, any = false;
          while ((m = g.exec(body))) { any = true; if (m.index > pos) { found = m.index; break; } }
          if (!any) missing.push(name); else if (found < 0) swapped.push(name); else pos = found;
        }
        res.push(missing.length ? { f, st: "dropped", steps: missing.length, why: `step${missing.length > 1 ? "s" : ""} dropped: ${missing.join(", ")}${swapped.length ? `; out of order: ${swapped.join(", ")}` : ""}` }
          : swapped.length ? { f, st: "changed", why: `out of order: ${swapped.join(", ")}` } : { f, st: "kept", why: `all ${f.steps.length} steps in order` });
      } else if (f.kind === "scope") {
        res.push(!hit.length ? { f, st: "ok", why: "local rule not used" } : hit.every((s) => f.scope.test(s)) ? { f, st: "ok", why: "local rule kept with its scope" } : { f, st: "leaked", why: "local rule stated for every customer" });
      } else if (f.kind === "noquiz") {
        const qz = cards.filter((c) => c && c.type === "quiz" && (f.re.test(c.q) || f.re.test(String((c.options || [])[c.answer]))));
        res.push(qz.length ? { f, st: "quizzed", why: `quiz asks: “${qz[0].q}”` } : { f, st: "ok", why: "not quizzed" });
      }
    }
    // Quiz answers: every quantity in the marked answer must be in the source, and most of its content words too.
    const srcQ = quantities(srcText), srcW = new Set(content(srcText));
    const quiz = cards.filter((c) => c && c.type === "quiz").map((c) => {
      const ans = String((c.options || [])[c.answer] == null ? "" : c.options[c.answer]);
      const qs = [...quantities(ans)], miss = qs.filter((x) => !srcQ.has(x)), cw = content(ans), cov = cw.length ? cw.filter((w) => srcW.has(w)).length / cw.length : 1;
      const ok = !miss.length && cov >= 0.6;
      return { q: c.q, ans, ok, why: ok ? "answer found in the source" : miss.length ? `“${miss.join(", ")}” is not in the source` : `only ${Math.round(100 * cov)}% of the answer's words are in the source` };
    });
    const pc = cards.find((c) => c && c.type === "plain" && c.ref === src.plain.ref), pSrc = src.paras[src.plain.para];
    const plain = pc ? { src: pSrc, text: pc.text, atoms: src.plain.atoms.map(([name, re]) => ({ name, ok: re.test(pc.text) })), lixSrc: lix(pSrc), lixPlain: lix(pc.text) } : null;
    return { res, quiz, plain };
  }
  function summarise(rel) {
    const s = { kept: 0, keepN: 0, changed: 0, dropped: 0, steps: 0, leaked: 0, quizzed: 0, unsupported: 0, quizN: 0, atomsLost: 0, atomsN: 0, lixSrc: 0, lixPlain: 0, plainN: 0 };
    for (const src of SOURCES) {
      const r = check(src, rel[src.id] || []);
      r.res.forEach((x) => { if (["ratio", "num", "rule", "term", "order"].includes(x.f.kind)) { s.keepN++; if (x.st === "kept") s.kept++; if (x.st === "changed") s.changed++; if (x.st === "dropped") s.dropped++; }
        if (x.steps) s.steps += x.steps; if (x.st === "leaked") s.leaked++; if (x.st === "quizzed") s.quizzed++; });
      r.quiz.forEach((q) => { s.quizN++; if (!q.ok) s.unsupported++; });
      if (r.plain) { s.plainN++; s.atomsN += r.plain.atoms.length; s.atomsLost += r.plain.atoms.filter((a) => !a.ok).length; s.lixSrc += r.plain.lixSrc; s.lixPlain += r.plain.lixPlain; }
      else { s.atomsN += src.plain.atoms.length; s.atomsLost += src.plain.atoms.length; }
    }
    return s;
  }

  // ---- Rendering --------------------------------------------------------------------------------------------------
  let cur = 0, own = null;
  const relNames = Object.keys(RELEASES);
  const PILL = { kept: "good", ok: "good", changed: "bad", dropped: "bad", leaked: "bad", quizzed: "warn" };
  function phone(cards) {
    return `<div class="lng-phone">${cards.map((c, i) => c.type === "quiz"
      ? `<div class="lng-card"><div class="label">Quiz</div><b>${esc(c.q)}</b>${(c.options || []).map((o, k) => `<div class="lng-opt${k === c.answer ? " lng-ans" : ""}">${esc(o)}</div>`).join("")}</div>`
      : `<div class="lng-card"><div class="label">${c.type === "plain" ? "Plain-language card" : "Lesson card"}</div>${esc(c.text)}</div>`).join("")}</div>`;
  }
  function factTable(src, r) {
    const rows = r.res.map((x) => `<tr><td>${esc(x.f.id)}<div class="note small">${esc(x.f.kind)}</div></td><td><span class="pill ${PILL[x.st] || "info"}">${esc(x.st)}</span></td><td class="small">${esc(x.why)}</td></tr>`).join("")
      + r.quiz.map((q) => `<tr><td>Quiz: ${esc(q.q)}<div class="note small">marked answer: ${esc(q.ans)}</div></td><td><span class="pill ${q.ok ? "good" : "bad"}">${q.ok ? "supported" : "unsupported"}</span></td><td class="small">${esc(q.why)}</td></tr>`).join("");
    const p = r.plain;
    const plain = p ? `<div class="card" style="margin-top:12px"><div class="label">Plain-language card against the source passage</div>
      <div class="grid2"><div class="small"><b>Source</b> · LIX ${p.lixSrc.toFixed(0)}<br>${esc(p.src)}</div><div class="small"><b>Plain version</b> · LIX ${p.lixPlain.toFixed(0)}<br>${esc(p.text)}</div></div>
      <div class="row small" style="margin-top:8px">${p.atoms.map((a) => `<span class="pill ${a.ok ? "good" : "bad"}">${a.ok ? "kept" : "lost"}: ${esc(a.name)}</span>`).join("")}</div></div>`
      : '<p class="err">No plain-language card for this source.</p>';
    return `<div class="tablewrap"><table><tr><th>Hand-marked fact or quiz card</th><th>Result</th><th>Why</th></tr>${rows}</table></div>${plain}`;
  }
  function scoreTable(named) {
    const n = Object.keys(named), S = Object.fromEntries(n.map((k) => [k, summarise(named[k])]));
    const row = (lbl, f, note) => `<tr><td>${lbl}${note ? `<div class="note small">${note}</div>` : ""}</td>${n.map((k) => `<td class="mono">${f(S[k])}</td>`).join("")}</tr>`;
    return `<div class="tablewrap"><table><tr><th>All four sources</th>${n.map((k) => `<th>${esc(k)}</th>`).join("")}</tr>
      ${row("Facts kept", (s) => `${s.kept}/${s.keepN}`, "dilutions, quantities, step orders, prohibitions, named details")}
      ${row("Facts changed", (s) => s.changed, "different value, steps reordered, “never” weakened")}
      ${row("Safety steps dropped", (s) => s.steps)}
      ${row("Local rules applied to every customer", (s) => s.leaked)}
      ${row("Quiz answers not supported by the source", (s) => `${s.unsupported}/${s.quizN}`)}
      ${row("Trivia turned into quiz questions", (s) => s.quizzed)}
      ${row("Meaning lost in plain-language cards", (s) => `${s.atomsLost}/${s.atomsN} points`)}
      ${row("Mean LIX, source → plain card", (s) => (s.plainN ? `${(s.lixSrc / s.plainN).toFixed(0)} → ${(s.lixPlain / s.plainN).toFixed(0)}` : "n/a"), "lower is easier to read")}</table></div>`;
  }
  function render() {
    const src = SOURCES[cur], relName = document.getElementById("lng-rel").value, rel = relName === "__own" && own ? own : RELEASES[relName] || RELEASES[relNames[0]];
    document.getElementById("lng-src").innerHTML = SOURCES.map((s, i) => `<button class="${i === cur ? "on" : ""}" data-i="${i}">${esc(s.sector)}</button>`).join("");
    const hl = new Set(src.facts.map((f) => f.para).concat([src.plain.para]));
    document.getElementById("lng-doc").innerHTML = `<div class="label">Source SOP · ${esc(src.sector)}</div><h3>${esc(src.title)}</h3>${src.paras.map((p, i) => `<p class="small${hl.has(i) ? " lng-mark" : ""}">${esc(p)}</p>`).join("")}
      <div class="note small">Shaded paragraphs hold a hand-marked fact. Course target: all customer sites.</div>`;
    const cards = rel[src.id] || [];
    document.getElementById("lng-phone").innerHTML = `<div class="label" style="text-align:center">Generated course, as a learner sees it</div>${phone(cards)}`;
    let r; try { r = check(src, cards); document.getElementById("lng-facts").innerHTML = factTable(src, r); } catch (e) { document.getElementById("lng-facts").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    const named = { ...RELEASES }; if (own) named["Your edit"] = own;
    document.getElementById("lng-score").innerHTML = scoreTable(named);
    document.getElementById("lng-ta").value = JSON.stringify(cards, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("lng-rel").innerHTML = relNames.map((n) => `<option>${esc(n)}</option>`).join("") + '<option value="__own">Your edit</option>';
    document.getElementById("lng-src").onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (b) { cur = +b.dataset.i; render(); } };
    document.getElementById("lng-rel").oninput = render;
    document.getElementById("lng-run").onclick = () => {
      const out = document.getElementById("lng-own");
      let cards; try { cards = JSON.parse(document.getElementById("lng-ta").value); check(SOURCES[cur], cards); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const base = document.getElementById("lng-rel").value;
      own = JSON.parse(JSON.stringify(base === "__own" && own ? own : RELEASES[base] || RELEASES[relNames[0]])); own[SOURCES[cur].id] = cards;
      out.innerHTML = '<p class="small">Scored as “Your edit”: this source uses your cards, the other three keep the course you started from.</p>';
      document.getElementById("lng-rel").value = "__own"; render();
    };
    render();
  });
})();
