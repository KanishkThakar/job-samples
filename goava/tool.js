/* Company signal test set (demo). A synthetic Nordic company register and a feed of job posts, news items and
   register updates in Swedish, Norwegian, Danish and Finnish, with traps planted on purpose: a reposted job, near-
   identical company names, a parent and its subsidiary, a press release about a customer, interim role changes,
   posts in languages the rules were not built on, and plain records with no signal. Every item is marked by hand
   with the right company, the right signal and the source text that proves it. Three rule-based extraction
   versions actually run on the text in the browser and are scored on correct signals, false signals, wrong company
   matches and accuracy per language. All companies, register numbers, people and texts are invented; register
   numbers start with 99 and are not real. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const LANG = { sv: "Swedish", no: "Norwegian", da: "Danish", fi: "Finnish" };
  const SIG = { new_hiring: "New hiring", expansion: "Expansion", ceo_change: "CEO change", none: "No signal" };

  // ---------- Synthetic register (format of the numbers is a simplified placeholder; all numbers are fake) ----------
  const REG = [
    { org: "999101-0011", name: "Kvarnlid Logistik AB", cc: "SE", industry: "Third-party logistics" },
    { org: "999101-0029", name: "Kvarnlid Logistic Partners AB", cc: "SE", industry: "Logistics consulting" },
    { org: "999102-0035", name: "Brovalla Solkraft AB", cc: "SE", industry: "Solar panel installation", parent: "999102-0019" },
    { org: "999102-0019", name: "Brovalla Group AB", cc: "SE", industry: "Investment holding" },
    { org: "999103-0047", name: "Tessmo Verkstad AB", cc: "SE", industry: "Industrial machinery" },
    { org: "999104-0052", name: "Lunnberg Bygg AB", cc: "SE", industry: "Construction" },
    { org: "999105-0068", name: "Ödegran Konsult AB", cc: "SE", industry: "Management consulting" },
    { org: "999106-0074", name: "Snörvik Analys AB", cc: "SE", industry: "Market research" },
    { org: "999 207 811", name: "Fjordvik Sjømat AS", cc: "NO", industry: "Seafood processing" },
    { org: "99308822", name: "Holmsted Data ApS", cc: "DK", industry: "IT services" },
    { org: "9940912-3", name: "Kalliokoski Ohjelmistot Oy", cc: "FI", industry: "Software" },
    { org: "9941023-4", name: "Lumivaara Oy", cc: "FI", industry: "Furniture manufacturing" },
  ];
  const BYORG = Object.fromEntries(REG.map((r) => [r.org, r]));
  const coName = (o) => (BYORG[o] ? BYORG[o].name : o || "none");

  // ---------- The feed: every item marked by hand (gold) ----------
  // proof = the exact source text that proves the gold signal (empty when the right answer is "no signal").
  const ITEMS = [
    { id: "G01", lang: "sv", kind: "Job post", date: "2026-11-03", pub: "Kvarnlid Logistik AB", ref: "9-3102", history: [], tags: ["clean"],
      text: "Kvarnlid Logistik AB söker en lagerchef till vår nya terminal i Jönköping. Du leder 14 lagerarbetare i skift.",
      gold: { org: "999101-0011", signal: "new_hiring", proof: "Kvarnlid Logistik AB söker en lagerchef" } },
    { id: "G02", lang: "sv", kind: "Job post", date: "2026-11-10", pub: "Kvarnlid Logistik AB", ref: "9-4471", history: ["2026-08-12", "2026-09-30"], tags: ["reposted job"],
      text: "Kvarnlid Logistik AB söker en säljare inom tredjepartslogistik. Ref 9-4471.",
      gold: { org: "999101-0011", signal: "none", proof: "" }, why: "Third posting of ref 9-4471 (first seen 2026-08-12). A role that is hard to fill, not new hiring." },
    { id: "G03", lang: "sv", kind: "Job post", date: "2026-11-04", pub: "Kvarnlid Logistic Partners AB", ref: "9-5520", history: [], tags: ["near-identical name"],
      text: "Kvarnlid Logistic Partners AB söker en logistikkonsult med erfarenhet av lageroptimering.",
      gold: { org: "999101-0029", signal: "new_hiring", proof: "Kvarnlid Logistic Partners AB söker en logistikkonsult" }, why: "A different company from Kvarnlid Logistik AB, one word apart." },
    { id: "G04", lang: "sv", kind: "News", date: "2026-11-06", pub: "Regional business news (synthetic)", tags: ["parent and subsidiary"],
      text: "Brovalla Solkraft AB öppnar nytt kontor i Umeå och anställer tio installatörer. Bolaget ingår i Brovalla Group AB.",
      gold: { org: "999102-0035", signal: "expansion", proof: "Brovalla Solkraft AB öppnar nytt kontor i Umeå" }, why: "The subsidiary installs solar panels; the parent is a holding company. Its industry decides which ICP segment the lead lands in." },
    { id: "G05", lang: "sv", kind: "Job post", date: "2026-11-07", pub: "Brovalla Group AB", ref: "9-6013", history: [], tags: ["parent and subsidiary"],
      text: "Brovalla Group AB söker en koncerncontroller till huvudkontoret i Stockholm.",
      gold: { org: "999102-0019", signal: "new_hiring", proof: "Brovalla Group AB söker en koncerncontroller" } },
    { id: "G06", lang: "sv", kind: "Press release", date: "2026-11-11", pub: "Tessmo Verkstad AB", tags: ["news about a customer"],
      text: "Pressmeddelande från Tessmo Verkstad AB. Lunnberg Bygg AB bygger en ny fabrik för takelement i Gävle och har valt Tessmo som leverantör av pressar.",
      gold: { org: "999104-0052", signal: "expansion", proof: "Lunnberg Bygg AB bygger en ny fabrik för takelement i Gävle" }, why: "The supplier publishes it, but the company that is expanding is its customer." },
    { id: "G07", lang: "sv", kind: "News", date: "2026-11-12", pub: "Regional business news (synthetic)", tags: ["interim role"],
      text: "Ödegran Konsult AB har utsett Maja Ekdahl till tillförordnad vd från 1 december, medan styrelsen rekryterar en permanent vd.",
      gold: { org: "999105-0068", signal: "none", proof: "" }, why: "Tillförordnad means acting. The real CEO change comes later." },
    { id: "G08", lang: "sv", kind: "News", date: "2026-11-13", pub: "Regional business news (synthetic)", tags: ["clean"],
      text: "Snörvik Analys utser Henrik Dalqvist till ny vd. Han tillträder i februari och efterträder grundaren.",
      gold: { org: "999106-0074", signal: "ceo_change", proof: "Snörvik Analys utser Henrik Dalqvist till ny vd" }, why: "News text often drops the AB." },
    { id: "G09", lang: "sv", kind: "Register update", date: "2026-11-14", pub: "Register feed (synthetic)", tags: ["plain record"],
      text: "Snörvik Analys AB, org.nr 999106-0074. Årsredovisning för 2025 inkommen. Inga ändringar i styrelse eller adress.",
      gold: { org: "999106-0074", signal: "none", proof: "" } },
    { id: "G10", lang: "no", kind: "Job post", date: "2026-11-05", pub: "Fjordvik Sjømat AS", ref: "9-7104", history: [], tags: ["other language"],
      text: "Fjordvik Sjømat AS søker salgssjef for eksport til Tyskland og Polen.",
      gold: { org: "999 207 811", signal: "new_hiring", proof: "Fjordvik Sjømat AS søker salgssjef" } },
    { id: "G11", lang: "no", kind: "News", date: "2026-11-09", pub: "Regional business news (synthetic)", tags: ["interim role", "other language"],
      text: "Fjordvik Sjømat AS har ansatt Ola Brekkestad som konstituert daglig leder etter at Kari Vangsnes gikk av.",
      gold: { org: "999 207 811", signal: "none", proof: "" }, why: "Konstituert daglig leder is an acting CEO." },
    { id: "G12", lang: "no", kind: "Register update", date: "2026-11-15", pub: "Register feed (synthetic)", tags: ["plain record", "other language"],
      text: "Fjordvik Sjømat AS, org.nr 999 207 811. Ny forretningsadresse i Ålesund. Ingen endringer i styret.",
      gold: { org: "999 207 811", signal: "none", proof: "" } },
    { id: "G13", lang: "da", kind: "Job post", date: "2026-11-05", pub: "Holmsted Data ApS", ref: "9-8230", history: [], tags: ["other language"],
      text: "Holmsted Data ApS søger en salgschef til vores kontor i Odense.",
      gold: { org: "99308822", signal: "new_hiring", proof: "Holmsted Data ApS søger en salgschef" } },
    { id: "G14", lang: "da", kind: "News", date: "2026-11-10", pub: "Regional business news (synthetic)", tags: ["other language"],
      text: "Holmsted Data ApS åbner nyt kontor i Aarhus med plads til 30 konsulenter.",
      gold: { org: "99308822", signal: "expansion", proof: "Holmsted Data ApS åbner nyt kontor i Aarhus" } },
    { id: "G15", lang: "da", kind: "Register update", date: "2026-11-16", pub: "Register feed (synthetic)", tags: ["plain record", "other language"],
      text: "Holmsted Data ApS, CVR 99308822. Årsregnskab for 2025 modtaget. Ingen ændringer i ledelsen.",
      gold: { org: "99308822", signal: "none", proof: "" } },
    { id: "G16", lang: "fi", kind: "Job post", date: "2026-11-06", pub: "Kalliokoski Ohjelmistot Oy", ref: "9-9311", history: [], tags: ["other language"],
      text: "Kalliokoski Ohjelmistot Oy hakee myyntipäällikköä Tampereen toimistoonsa.",
      gold: { org: "9940912-3", signal: "new_hiring", proof: "Kalliokoski Ohjelmistot Oy hakee myyntipäällikköä" } },
    { id: "G17", lang: "fi", kind: "News", date: "2026-11-12", pub: "Regional business news (synthetic)", tags: ["interim role", "other language"],
      text: "Kalliokoski Ohjelmistot Oy:n vt. toimitusjohtajaksi on nimitetty Aino Riihelä.",
      gold: { org: "9940912-3", signal: "none", proof: "" }, why: "Vt. means acting." },
    { id: "G18", lang: "fi", kind: "News", date: "2026-11-13", pub: "Regional business news (synthetic)", tags: ["plain record", "other language"],
      text: "Lumivaara Oy hakee yrityssaneerausta, kun Kouvolan tehtaan tilauskanta on heikentynyt.",
      gold: { org: "9941023-4", signal: "none", proof: "" }, why: "Hakee also means applies for: this is a restructuring application, not a job post." },
  ];
  // Hand marks are checked against the text: each proof must appear verbatim and every gold company must exist.
  ITEMS.forEach((it) => { if (it.gold.proof && it.text.indexOf(it.gold.proof) < 0) throw new Error(it.id + " proof not in text"); if (!BYORG[it.gold.org]) throw new Error(it.id + " gold org"); });

  // ---------- Extraction versions (rule-based, they really run on the text) ----------
  const low = (s) => s.toLowerCase();
  const fold = (s) => low(s).replace(/ø/g, "ö").replace(/æ/g, "ä");           // Norwegian and Danish letters to Swedish ones (same length)
  const SUFFIX = /\s+(ab|as|aps|oy)$/i;
  // Sentence spans; a period after a short lowercase abbreviation (vt., t.f.) does not end a sentence.
  const sentences = (t) => {
    const out = []; let start = 0;
    for (let i = 0; i < t.length; i++) {
      if (t[i] !== "." || !(i + 1 === t.length || /\s/.test(t[i + 1]))) continue;
      const word = t.slice(0, i).split(/\s/).pop();
      if (/^[a-zåäö.]{1,3}$/.test(word)) continue;
      out.push({ s: start, e: i + 1 }); start = i + 1; while (start < t.length && /\s/.test(t[start])) start++;
    }
    if (start < t.length) out.push({ s: start, e: t.length });
    return out;
  };
  // Rules as [signal, regex]; checked in this order.
  const RULES = {
    v1: [["ceo_change", /\b(ny|nya|utsedd|utsett|utser)\b[^.]{0,50}\bvd\b/], ["expansion", /öppnar (ett )?nytt kontor|ny fabrik/], ["new_hiring", /\bsöker\b/]],
    v2: [["ceo_change", /\b(ny|nya|utsedd|utsett|utser|ansatt|tilsatt)\b[^.]{0,60}\b(vd|daglig leder)\b/], ["expansion", /öppnar (ett )?nytt kontor|ny fabrik/], ["new_hiring", /\bsöker\b/]],
    v3: [["ceo_change", /\b(ny|nya|utsedd|utsett|utser|ansatt|tilsatt|ansat|udnævnt)\b[^.]{0,60}\b(vd|daglig leder|direktör)\b|toimitusjohtaja[^.]{0,40}nimitetty|nimitetty[^.]{0,40}toimitusjohtaja/], ["expansion", /öppnar (ett )?nytt kontor|ny fabrik|åbner nyt kontor|avaa uuden toimiston/], ["new_hiring", /\bsöker\b|\bsöger\b|\bhakee\b/]],
  };
  const INTERIM = { v1: null, v2: /tillförordnad|\bt\.f\.|\btf vd\b/, v3: /tillförordnad|\bt\.f\.|\btf vd\b|konstituert|konstitueret|\bvt\.|väliaikai/ };
  const VERSIONS = {
    "Extractor v1": { key: "v1", tuned: ["sv"], note: "Swedish keyword rules. Matches a company by the first word of its name, scanning the register top to bottom, and takes the industry from the group when a company has a parent. No repost check, no interim check. Evidence is the first sentence of the item." },
    "Extractor v2": { key: "v2", tuned: ["sv", "no"], note: "Adds a repost check on the job reference, a Swedish interim check, Norwegian letters folded to Swedish ones and the Norwegian CEO title. Matches the full legal name (with AB, AS, ApS or Oy), picks the company that comes right before the signal words in that sentence, and takes the industry from the matched company. Evidence is a short window around the signal words." },
    "Extractor v3": { key: "v3", tuned: ["sv", "no", "da"], note: "Matches names with or without the legal suffix, adds Danish rules and interim words for all four languages, and evidence is the whole sentence with the signal. Its Finnish rules were added from a word list and not tuned on Finnish items." },
  };

  function findCompanies(text, mode) {
    const f = mode === "first" ? low : fold, T = f(text), hits = [];
    for (const r of REG) {
      let needle;
      if (mode === "first") needle = low(r.name.split(" ")[0]);
      else if (mode === "legal") needle = fold(r.name);
      else needle = fold(r.name.replace(SUFFIX, ""));
      let i = T.indexOf(needle);
      while (i >= 0) { const before = i === 0 ? " " : T[i - 1], after = T[i + needle.length] || " "; if (!/[a-zåäöü]/.test(before) && !/[a-zåäöü]/.test(after)) { hits.push({ r, s: i, e: i + needle.length }); break; } i = T.indexOf(needle, i + 1); }
    }
    return hits;
  }

  function extract(vkey, it) {
    const T = vkey === "v1" ? low(it.text) : fold(it.text);              // v1 is Swedish only: no letter folding
    const none = (org) => ({ org: org || null, signal: "none", industry: org ? BYORG[org].industry : null, evidence: "" });
    let hit = null;
    for (const [sig, re] of RULES[vkey]) { const m = re.exec(T); if (m) { hit = { sig, s: m.index, e: m.index + m[0].length }; break; } }
    if (vkey === "v1") {
      const cos = findCompanies(it.text, "first"); const org = cos.length ? cos[0].r.org : null;      // register order, not text order
      if (!hit || !org) return none(org);
      const r = BYORG[org], ind = r.parent ? BYORG[r.parent].industry : r.industry;
      const s1 = sentences(it.text)[0];
      return { org, signal: hit.sig, industry: ind, evidence: it.text.slice(s1.s, s1.e) };
    }
    const cos = findCompanies(it.text, vkey === "v2" ? "legal" : "core");
    const anyOrg = cos.length ? cos.slice().sort((a, b) => a.s - b.s)[0].r.org : null;
    if (!hit) return none(anyOrg);
    if (it.history && it.history.length) return none(anyOrg);                                      // same job reference seen before
    const sent = sentences(it.text).find((x) => hit.s >= x.s && hit.s < x.e);
    const sentText = T.slice(sent.s, sent.e);
    if (INTERIM[vkey] && INTERIM[vkey].test(sentText)) return none(anyOrg);
    const inSent = cos.filter((c) => c.s >= sent.s && c.e <= sent.e);
    const before = inSent.filter((c) => c.e <= hit.s).sort((a, b) => b.e - a.e);
    const pick = before[0] || inSent.sort((a, b) => a.s - b.s)[0];
    if (!pick) return none(null);                                                                   // no company in the signal sentence: dropped
    const org = pick.r.org;
    const evidence = vkey === "v2" ? it.text.slice(Math.max(0, hit.s - 25), Math.min(it.text.length, hit.e + 40)) : it.text.slice(sent.s, sent.e);
    return { org, signal: hit.sig, industry: BYORG[org].industry, evidence };
  }
  const runVersion = (vkey) => Object.fromEntries(ITEMS.map((it) => [it.id, extract(vkey, it)]));

  // ---------- Scoring ----------
  const normOrg = (v) => { if (v == null || v === "") return null; const s = String(v).trim(); if (BYORG[s]) return s; const d = s.replace(/\D/g, ""); const byNum = REG.find((r) => r.org.replace(/\D/g, "") === d && d); if (byNum) return byNum.org; const byName = REG.find((r) => fold(r.name) === fold(s)); return byName ? byName.org : s; };
  const normSig = (v) => { const s = low(String(v == null ? "none" : v)).replace(/[\s-]+/g, "_"); return SIG[s] ? s : s === "" ? "none" : s; };
  // Evidence proves the signal if it is verbatim in the source and contains the whole hand-marked proof.
  function evidenceOk(it, ev) {
    if (!it.gold.proof) return true;
    if (!ev) return false;
    const i = it.text.indexOf(String(ev)); if (i < 0) return false;
    const p = it.text.indexOf(it.gold.proof), ov = Math.max(0, Math.min(i + ev.length, p + it.gold.proof.length) - Math.max(i, p));
    return ov === it.gold.proof.length;
  }
  function judge(it, o) {
    o = o || {}; const g = it.gold, org = normOrg(o.org), sig = normSig(o.signal);
    let v;
    if (g.signal === "none") v = sig === "none" ? "right (no signal)" : "false signal";
    else if (sig === "none") v = "missed";
    else if (org !== g.org) v = "wrong company";
    else if (sig !== g.signal) v = "false signal";
    else v = "correct signal";
    const right = v === "correct signal" || v === "right (no signal)";
    const ind = sig === "none" ? null : String(o.industry || "") === BYORG[g.org].industry || (org !== g.org ? null : false);
    const evOk = v === "correct signal" ? evidenceOk(it, o.evidence) : null;
    return { v, right, org, sig, ind, evOk };
  }
  function score(out, tuned) {
    const rows = ITEMS.map((it) => ({ it, o: out[it.id] || {}, j: judge(it, out[it.id]) }));
    const c = (f) => rows.filter(f).length;
    const pos = c((r) => r.it.gold.signal !== "none");
    const S = {
      rows, pos, n: rows.length,
      correct: c((r) => r.j.v === "correct signal"), falseSig: c((r) => r.j.v === "false signal"), wrongCo: c((r) => r.j.v === "wrong company"), missed: c((r) => r.j.v === "missed"),
      right: c((r) => r.j.right), predicted: c((r) => r.j.sig !== "none"),
      evOk: c((r) => r.j.evOk === true), indWrong: c((r) => r.j.v === "correct signal" && r.j.ind === false),
    };
    S.lang = Object.keys(LANG).map((L) => { const xs = rows.filter((r) => r.it.lang === L); return { L, n: xs.length, right: xs.filter((r) => r.j.right).length, pos: xs.filter((r) => r.it.gold.signal !== "none").length, found: xs.filter((r) => r.j.v === "correct signal").length, falseSig: xs.filter((r) => r.j.v === "false signal").length, missed: xs.filter((r) => r.j.v === "missed").length, wrongCo: xs.filter((r) => r.j.v === "wrong company").length, tuned: tuned ? tuned.includes(L) : null }; });
    if (tuned) {
      const grp = (xs) => ({ n: xs.length, pos: xs.filter((r) => r.it.gold.signal !== "none").length, found: xs.filter((r) => r.j.v === "correct signal").length, falseSig: xs.filter((r) => r.j.v === "false signal").length, wrongCo: xs.filter((r) => r.j.v === "wrong company").length });
      S.tunedG = grp(rows.filter((r) => tuned.includes(r.it.lang))); S.untunedG = grp(rows.filter((r) => !tuned.includes(r.it.lang)));
    }
    const tags = {}; rows.forEach((r) => r.it.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.j.right) tags[t].ok++; })); S.tags = tags;
    return S;
  }

  // ---------- UI ----------
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const OUT = Object.fromEntries(Object.entries(VERSIONS).map(([n, v]) => [n, runVersion(v.key)]));
  const names = Object.keys(VERSIONS);
  let current = names[1], own = null, sel = "G06";
  const verdictPill = (v) => `<span class="pill ${v === "correct signal" || v === "right (no signal)" ? "good" : v === "missed" ? "warn" : "bad"}">${esc(v)}</span>`;
  const mark = (text, span, cls) => { if (!span) return esc(text); const i = text.indexOf(span); if (i < 0) return esc(text); return esc(text.slice(0, i)) + `<span class="${cls}">${esc(span)}</span>` + esc(text.slice(i + span.length)); };
  const curOut = () => (current === "__own" ? own : OUT[current]);
  const curTuned = () => (current === "__own" ? null : VERSIONS[current].tuned);

  function drawTabs() {
    $("goa-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">My output</button>`;
    $("goa-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      if (b.dataset.n === "__own" && !own) { scoreOwn(); return; }
      current = b.dataset.n; if (current !== "__own") $("goa-ta").value = JSON.stringify(OUT[current], null, 1); render();
    }));
  }
  function render() {
    drawTabs();
    const out = curOut(), tuned = curTuned(), S = score(out, tuned);
    const base = current !== names[0] ? score(OUT[names[0]], VERSIONS[names[0]].tuned) : null;
    $("goa-vnote").innerHTML = current === "__own" ? "Your pasted output, scored against the hand marks." : esc(VERSIONS[current].note) + ` <b>Tuned on:</b> ${tuned.map((l) => LANG[l]).join(", ")}.`;
    $("goa-stats").innerHTML = `
      <div class="card"><div class="label">Correct signals</div><div class="stat">${S.correct}/${S.pos} <small>${pct(S.correct, S.pos)}% of real signals</small></div><div class="note">${S.missed} missed · ${S.evOk} of ${S.correct} with evidence that proves it${S.indWrong ? ` · ${S.indWrong} with the wrong industry` : ""}</div></div>
      <div class="card"><div class="label">False signals</div><div class="stat" style="color:${S.falseSig ? "var(--bad)" : "var(--good)"}">${S.falseSig}</div><div class="note">A signal where the hand mark says there is none (or the wrong kind). ${S.predicted} signals sent in total.</div></div>
      <div class="card"><div class="label">Wrong company matches</div><div class="stat" style="color:${S.wrongCo ? "var(--bad)" : "var(--good)"}">${S.wrongCo}</div><div class="note">A real signal sent to another company's CRM record. Items fully right: ${S.right}/${S.n}${base ? ` (${names[0]}: ${base.right}/${base.n})` : ""}.</div></div>`;
    const g = (x) => `<b>${x.found} of ${x.pos}</b> real signals found (${pct(x.found, x.pos)}%), ${x.falseSig} false, ${x.wrongCo} to the wrong company`;
    const tunedLine = tuned && S.untunedG.n ? `<div class="note" style="margin-top:8px">Languages it was tuned on: ${g(S.tunedG)}.<br>Languages it was not tuned on: ${g(S.untunedG)}.<br>Counting every item instead flatters the untuned languages, because a version that reads nothing still gets every no-signal item right.</div>` : "";
    $("goa-lang").innerHTML = `<div class="label">Items right, by language</div>${S.lang.map((x) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${LANG[x.L]} ${x.tuned === true ? '<span class="pill info">tuned</span>' : x.tuned === false ? '<span class="pill warn">not tuned</span>' : ""}</span><span class="mono">${x.right}/${x.n} items</span></div><div class="bar"><span style="width:${pct(x.right, x.n)}%;background:${x.right === x.n ? "var(--good)" : x.tuned === false ? "var(--warn)" : "var(--accent)"}"></span></div><div class="note small">signals found ${x.found}/${x.pos} · ${x.falseSig} false · ${x.missed} missed · ${x.wrongCo} wrong company</div></div>`).join("")}${tunedLine}`;
    $("goa-traps").innerHTML = `<div class="label">Items right, by trap</div>${Object.entries(S.tags).map(([t, v]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}`;
    $("goa-table").innerHTML = `<tr><th>Item</th><th>Lang</th><th>Source</th><th>Hand mark</th><th>This version</th><th>Verdict</th></tr>` + S.rows.map((r) => {
      const was = base && current !== "__own" ? base.rows.find((x) => x.it.id === r.it.id).j.right : null;
      const flag = was === true && !r.j.right ? ' <span class="pill bad">newly broken</span>' : was === false && r.j.right ? ' <span class="pill good">fixed</span>' : "";
      return `<tr data-id="${r.it.id}" style="cursor:pointer;${r.it.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.it.id}</td><td>${r.it.lang}</td><td class="small">${esc(r.it.kind)}</td><td class="small">${esc(SIG[r.it.gold.signal])}${r.it.gold.signal !== "none" ? " · " + esc(coName(r.it.gold.org)) : ""}</td><td class="small">${esc(SIG[r.j.sig] || r.j.sig)}${r.j.sig !== "none" ? " · " + esc(coName(r.j.org)) : ""}</td><td>${verdictPill(r.j.v)}${flag}</td></tr>`;
    }).join("");
    $("goa-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const r = S.rows.find((x) => x.it.id === sel), it = r.it, o = r.o;
    $("goa-item").innerHTML = `<div class="row" style="justify-content:space-between"><div class="label" style="margin:0">${it.id} · ${esc(it.kind)} · ${LANG[it.lang]} · ${it.date}</div><div>${it.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div></div>
      <div class="small note" style="margin-top:4px">Published by ${esc(it.pub)}${it.ref ? ` · job reference ${esc(it.ref)}` : ""}${it.history && it.history.length ? ` · same reference seen on ${it.history.join(" and ")}` : it.ref ? " · reference not seen before" : ""}</div>
      <div class="case" style="font-size:15.5px">${mark(it.text, it.gold.proof, "diff-add")}</div>
      <div class="grid2"><div><div class="label">Hand mark</div><div class="small"><b>Company:</b> ${esc(coName(it.gold.org))} <span class="mono">${esc(it.gold.org)}</span><br><b>Signal:</b> ${esc(SIG[it.gold.signal])}<br><b>Industry:</b> ${esc(BYORG[it.gold.org].industry)}<br><b>Proof:</b> ${it.gold.proof ? "highlighted in green" : "none needed"}${it.why ? `<br><span class="note">${esc(it.why)}</span>` : ""}</div></div>
      <div><div class="label">What would reach the CRM</div><div class="small"><b>Company:</b> ${o.org ? esc(coName(r.j.org)) + ` <span class="mono">${esc(o.org)}</span>` : "none"}<br><b>Signal:</b> ${esc(SIG[r.j.sig] || r.j.sig)}<br><b>Industry:</b> ${esc(o.industry || "none")} ${r.j.ind === false ? '<span class="pill bad">wrong segment</span>' : ""}<br><b>Evidence:</b> ${o.evidence ? `<span class="mono">‘${esc(o.evidence)}’</span> ${r.j.evOk === true ? '<span class="pill good">proves it</span>' : r.j.evOk === false ? '<span class="pill bad">does not prove it</span>' : ""}` : "none"}<br>${verdictPill(r.j.v)}</div></div></div>`;
  }
  function scoreOwn() {
    let out; try { out = JSON.parse($("goa-ta").value); $("goa-msg").textContent = ""; } catch (e) { $("goa-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    own = out; current = "__own"; render();
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("goa-reg").innerHTML = `<tr><th>Register no. (fake)</th><th>Company</th><th>Country</th><th>Industry</th><th>Parent</th></tr>` + REG.map((r) => `<tr><td class="mono">${esc(r.org)}</td><td>${esc(r.name)}</td><td>${r.cc}</td><td>${esc(r.industry)}</td><td>${r.parent ? esc(coName(r.parent)) : ""}</td></tr>`).join("");
    $("goa-ta").value = JSON.stringify(OUT[current], null, 1);
    $("goa-go").onclick = scoreOwn;
    render();
  });
})();
