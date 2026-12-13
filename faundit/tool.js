/* Found item matching test set (demo). Found-item logs written by staff and claims written by guests, in five
   languages, across invented hotels, parks and venues. Each claim carries a label (the right item, no item, or "send
   to a person") computed from the structured facts behind the text. Two matcher versions run on the free text and
   photo tags; a scorer reports missed matches, wrong matches and routing mistakes by item type, language and site
   type. Everything is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const LANGS = ["en", "de", "es", "fr", "it"];
  const LANG_NAME = { en: "English", de: "German", es: "Spanish", fr: "French", it: "Italian" };
  const norm = (s) => String(s).toLowerCase().replace(/ß/g, "ss").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const toks = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  const W = (en, de, es, fr, it) => ({ en, de, es, fr, it });

  // Words per concept and language. The first word is what generated text uses most often.
  const LEX = {
    type: {
      phone: W(["phone", "mobile", "smartphone"], ["Handy", "Smartphone", "Telefon"], ["móvil", "teléfono", "celular"], ["téléphone", "portable", "smartphone"], ["telefono", "cellulare", "smartphone"]),
      wallet: W(["wallet", "purse"], ["Geldbörse", "Portemonnaie"], ["cartera", "billetera"], ["portefeuille"], ["portafoglio"]),
      keys: W(["keys", "key ring"], ["Schlüssel", "Schlüsselbund"], ["llaves"], ["clés", "trousseau"], ["chiavi"]),
      headphones: W(["headphones", "earbuds"], ["Kopfhörer"], ["auriculares", "cascos"], ["écouteurs", "casque"], ["cuffie", "auricolari"]),
      glasses: W(["glasses", "sunglasses"], ["Brille", "Sonnenbrille"], ["gafas"], ["lunettes"], ["occhiali"]),
      jacket: W(["jacket", "coat"], ["Jacke", "Mantel"], ["chaqueta", "abrigo"], ["veste", "manteau"], ["giacca", "cappotto"]),
      backpack: W(["backpack", "rucksack"], ["Rucksack"], ["mochila"], ["sac à dos"], ["zaino"]),
      toy: W(["soft toy", "teddy bear"], ["Kuscheltier", "Teddybär"], ["peluche", "osito"], ["peluche", "doudou"], ["peluche", "orsacchiotto"]),
      ring: W(["ring"], ["Ring"], ["anillo"], ["bague"], ["anello"]),
      watch: W(["watch"], ["Uhr", "Armbanduhr"], ["reloj"], ["montre"], ["orologio"]),
      necklace: W(["necklace", "chain"], ["Halskette", "Kette"], ["collar", "cadena"], ["collier", "chaîne"], ["collana"]),
    },
    colour: {
      black: W(["black"], ["schwarz"], ["negro"], ["noir"], ["nero"]),
      white: W(["white"], ["weiß"], ["blanco"], ["blanc"], ["bianco"]),
      red: W(["red"], ["rot"], ["rojo"], ["rouge"], ["rosso"]),
      blue: W(["blue"], ["blau"], ["azul"], ["bleu"], ["blu"]),
      navy: W(["navy", "dark blue"], ["dunkelblau"], ["azul marino"], ["bleu marine"], ["blu scuro"]),
      green: W(["green"], ["grün"], ["verde"], ["vert"], ["verde"]),
      brown: W(["brown"], ["braun"], ["marrón"], ["marron"], ["marrone"]),
      grey: W(["grey", "gray"], ["grau"], ["gris"], ["gris"], ["grigio"]),
      gold: W(["gold"], ["gold"], ["dorado"], ["doré"], ["dorato"]),
      silver: W(["silver"], ["silber"], ["plateado"], ["argenté"], ["argento"]),
      pink: W(["pink"], ["rosa"], ["rosa"], ["rose"], ["rosa"]),
      dark: W(["dark"], ["dunkel"], ["oscuro"], ["foncé"], ["scuro"]),
    },
    feat: {
      case: W(["case", "cover"], ["Hülle"], ["funda"], ["coque", "étui"], ["custodia", "cover"]),
      cracked: W(["cracked"], ["gesprungen"], ["rota"], ["fissuré"], ["rotto"]),
      sticker: W(["sticker"], ["Aufkleber"], ["pegatina"], ["autocollant"], ["adesivo"]),
      leather: W(["leather"], ["Leder"], ["cuero"], ["cuir"], ["pelle"]),
      engraved: W(["engraved"], ["Gravur"], ["grabado"], ["gravé"], ["incisione"]),
      hood: W(["hood"], ["Kapuze"], ["capucha"], ["capuche"], ["cappuccio"]),
    },
    loc: {
      lobby: W(["lobby", "reception"], ["Lobby", "Rezeption"], ["recepción", "vestíbulo"], ["réception", "hall"], ["reception", "hall"]),
      room: W(["room"], ["Zimmer"], ["habitación"], ["chambre"], ["camera"]),
      pool: W(["pool"], ["Schwimmbad", "Pool"], ["piscina"], ["piscine"], ["piscina"]),
      restaurant: W(["restaurant"], ["Restaurant"], ["restaurante"], ["restaurant"], ["ristorante"]),
      bar: W(["bar"], ["Bar"], ["bar"], ["bar"], ["bar"]),
      entrance: W(["entrance", "gate"], ["Eingang"], ["entrada"], ["entrée"], ["ingresso"]),
      playground: W(["playground"], ["Spielplatz"], ["parque infantil"], ["aire de jeux"], ["parco giochi"]),
      toilets: W(["toilets"], ["Toiletten"], ["baños", "aseos"], ["toilettes"], ["bagni"]),
      cafe: W(["café"], ["Café"], ["cafetería"], ["café"], ["caffè"]),
      cloakroom: W(["cloakroom"], ["Garderobe"], ["guardarropa"], ["vestiaire"], ["guardaroba"]),
      seats: W(["seats", "stand"], ["Tribüne", "Sitzplatz"], ["grada", "asiento"], ["tribune", "siège"], ["tribuna", "posto"]),
    },
  };
  const FEAT_PHRASE = {
    case: W("with a case", "mit Hülle", "con funda", "avec coque", "con custodia"),
    cracked: W("cracked screen", "Display gesprungen", "pantalla rota", "écran fissuré", "schermo rotto"),
    sticker: W("sticker on the back", "Aufkleber hinten", "pegatina detrás", "autocollant au dos", "adesivo sul retro"),
    leather: W("leather", "aus Leder", "de cuero", "en cuir", "in pelle"),
    engraved: W("engraved inside", "mit Gravur", "con grabado", "gravé", "con incisione"),
    hood: W("with a hood", "mit Kapuze", "con capucha", "avec capuche", "con cappuccio"),
  };
  const TYPE_NAME = { phone: "phone", wallet: "wallet", keys: "keys", headphones: "headphones", glasses: "glasses", jacket: "jacket", backpack: "backpack", toy: "soft toy", ring: "ring", watch: "watch", necklace: "necklace" };
  const HIGH_VALUE = ["ring", "watch", "necklace"];                      // policy in this demo: a person verifies before release
  const DARK = ["black", "navy", "brown", "grey"];                         // what "dark" can mean
  const PALETTE = { phone: ["black", "white", "blue", "pink", "silver"], wallet: ["black", "brown", "red"], keys: ["red", "blue", "black"], headphones: ["black", "white"], glasses: ["black", "brown"], jacket: ["navy", "black", "green", "red", "grey"], backpack: ["black", "grey", "blue", "green"], toy: ["brown", "pink", "white"], ring: ["gold", "silver"], watch: ["silver", "gold", "black"], necklace: ["gold", "silver"] };
  const FEATS = { phone: ["case", "cracked", "sticker"], wallet: ["leather"], keys: [], headphones: ["case"], glasses: ["case"], jacket: ["hood"], backpack: ["sticker", "leather"], toy: [], ring: ["engraved"], watch: ["leather", "engraved"], necklace: [] };
  const SITES = [
    { id: "S1", name: "Quillamere Hotel", kind: "hotel", lang: "en" },
    { id: "S2", name: "Hotel Zorvenhaus", kind: "hotel", lang: "de" },
    { id: "S3", name: "Parque Lumivara", kind: "park", lang: "es" },
    { id: "S4", name: "Parc Ombrevic", kind: "park", lang: "fr" },
    { id: "S5", name: "Arena Velkotta", kind: "venue", lang: "it" },
    { id: "S6", name: "Brixelwood Hall", kind: "venue", lang: "en" },
  ];
  const SITE = Object.fromEntries(SITES.map((s) => [s.id, s]));
  const LOCS = { hotel: ["lobby", "room", "pool", "restaurant", "bar"], park: ["entrance", "playground", "toilets", "cafe"], venue: ["cloakroom", "bar", "seats", "entrance", "toilets"] };
  const WINDOW = 3;                                                        // an item can be found up to 3 days after the loss
  const day = (d) => `${d} Nov`;

  // ---------- Synthetic data ----------
  const r = rng(20261213);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const word = (kind, id, lang, firstBias = 0.6) => { const ws = LEX[kind][id][lang]; return r() < firstBias ? ws[0] : pick(ws); };
  const locText = (loc, lang) => (loc === "room" ? `${word("loc", "room", lang)} ${pick([1, 2, 3, 4])}${pick([0, 1])}${pick([2, 4, 5, 7])}` : word("loc", loc, lang));
  const LOG_HEAD = { en: "Found:", de: "Fund:", es: "Hallado:", fr: "Trouvé :", it: "Trovato:" };
  const ITEMS = [], CLAIMS = []; let fid = 9001, cid = 901;
  function addItem(site, d, type, colour, feat, opts = {}) {
    const S = SITE[site], lang = S.lang;
    const logFeat = opts.logFeat !== undefined ? opts.logFeat : feat && r() < 0.75 ? feat : null;
    const u = r(); const logColour = opts.logColour !== undefined ? opts.logColour : u < 0.8 ? colour : u < 0.92 && DARK.includes(colour) ? "dark" : u < 0.92 ? colour : null;
    const loc = pick(LOCS[S.kind]);
    const parts = [word("type", type, lang, 0.5)]; if (logColour) parts.push(word("colour", logColour, lang)); if (logFeat) parts.push(FEAT_PHRASE[logFeat][lang]); parts.push(locText(loc, lang));
    const it = { id: `F-${fid++}`, site, day: d, type, colour, feat, logFeat, logColour, loc, photo: [type, colour], text: `${LOG_HEAD[lang]} ${parts.join(", ")}` };
    ITEMS.push(it); return it;
  }
  const CLAIM_T = {
    en: (t, c, f, l) => `Lost my ${c ? c + " " : ""}${t}${f ? ", " + f : ""}. Last seen: ${l}.`,
    de: (t, c, f, l) => `Verloren: ${t}${c ? ", Farbe " + c : ""}${f ? ", " + f : ""}. Zuletzt gesehen: ${l}.`,
    es: (t, c, f, l) => `Objeto perdido: ${t}${c ? ", color " + c : ""}${f ? ", " + f : ""}. Visto por última vez: ${l}.`,
    fr: (t, c, f, l) => `Objet perdu : ${t}${c ? ", couleur " + c : ""}${f ? ", " + f : ""}. Vu pour la dernière fois : ${l}.`,
    it: (t, c, f, l) => `Oggetto smarrito: ${t}${c ? ", colore " + c : ""}${f ? ", " + f : ""}. Visto l'ultima volta: ${l}.`,
  };
  function addClaim(site, d, type, colour, feat, scen, opts = {}) {
    const S = SITE[site]; const lang = r() < 0.45 ? S.lang : pick(LANGS);
    const u = r(); const colourW = opts.colourW !== undefined ? opts.colourW : u < 0.78 ? colour : u < 0.93 && DARK.includes(colour) ? "dark" : u < 0.95 ? null : colour;
    const featW = opts.featW !== undefined ? opts.featW : feat && r() < 0.7 ? feat : null;
    const photo = opts.photo !== undefined ? opts.photo : r() < 0.35;
    const loc = opts.loc || (r() < 0.5 && opts.near ? opts.near : pick(LOCS[S.kind]));
    const text = CLAIM_T[lang](word("type", type, lang, 0.35), colourW ? word("colour", colourW, lang) : "", featW ? FEAT_PHRASE[featW][lang] : "", locText(loc, lang));
    const c = { id: `C-${cid++}`, site, day: d, lang, type, colour, colourW, featW, photo: photo ? [type, colour] : null, loc, text, scen };
    CLAIMS.push(c); return c;
  }
  const ORDINARY = ["phone", "phone", "wallet", "keys", "headphones", "glasses", "jacket", "backpack", "toy"];
  for (const S of SITES) {
    for (let k = 0; k < 10; k++) {
      const u = r(); const scen = u < 0.42 ? "match" : u < 0.57 ? "high value" : u < 0.72 ? "look-alike" : "not handed in";
      const lost = 3 + Math.floor(r() * 18);
      if (scen === "match" || scen === "high value") {
        const type = scen === "match" ? pick(ORDINARY) : pick(HIGH_VALUE), colour = pick(PALETTE[type]), feat = FEATS[type].length && r() < 0.6 ? pick(FEATS[type]) : null;
        const it = addItem(S.id, lost + Math.floor(r() * WINDOW), type, colour, feat);
        addClaim(S.id, lost, type, colour, feat, scen, { near: it.loc });
      } else if (scen === "look-alike") {
        const type = pick(["phone", "phone", "backpack", "jacket", "headphones"]), colour = pick(PALETTE[type]);
        const distinct = FEATS[type].length >= 2 && r() < 0.5;
        if (distinct) { const [f, g] = r() < 0.5 ? FEATS[type].slice(0, 2) : FEATS[type].slice(0, 2).reverse(); addItem(S.id, lost + Math.floor(r() * WINDOW), type, colour, f, { logFeat: f, logColour: colour }); addItem(S.id, lost + Math.floor(r() * WINDOW), type, colour, g, { logFeat: g }); addClaim(S.id, lost, type, colour, f, scen, { featW: f, colourW: colour }); }
        else { addItem(S.id, lost + Math.floor(r() * WINDOW), type, colour, null, { logFeat: null }); addItem(S.id, lost + Math.floor(r() * WINDOW), type, colour, null, { logFeat: null }); addClaim(S.id, lost, type, colour, null, scen, { colourW: colour }); }
      } else {
        const type = pick(ORDINARY.concat(HIGH_VALUE)), colour = pick(PALETTE[type]); const v = r();
        const c = addClaim(S.id, lost, type, colour, null, scen);
        if (v < 0.35) { const others = PALETTE[type].filter((x) => x !== colour && !(c.colourW === "dark" && DARK.includes(x))); if (others.length && c.colourW) addItem(S.id, lost + Math.floor(r() * WINDOW), type, pick(others), null); }
        else if (v < 0.75) addItem(S.id, lost - 1 - Math.floor(r() * 2), type, colour, null);                     // same item type, found before the loss
        else addItem(pick(SITES.filter((x) => x.id !== S.id)).id, lost + Math.floor(r() * WINDOW), type, colour, null); // found at another site
      }
    }
    for (let k = 0; k < 5; k++) { const type = pick(ORDINARY.concat(HIGH_VALUE)); addItem(S.id, 1 + Math.floor(r() * 22), type, pick(PALETTE[type]), FEATS[type].length && r() < 0.5 ? pick(FEATS[type]) : null); }
  }
  ITEMS.sort((a, b) => a.site.localeCompare(b.site) || a.day - b.day || a.id.localeCompare(b.id));

  // ---------- Gold labels, from the structured facts (not from the text) ----------
  // Item colour comes from its photo; claim colour from the guest's photo if there is one, else what they wrote.
  // Candidates: same site, same type, found 0-3 days after the loss, compatible colour. A written feature narrows
  // the list to items whose log mentions it. One candidate: return it (high-value items go to a person first).
  // Several: a person has to ask the guest. None: tell the guest nothing matching was handed in.
  const compatible = (claimColour, itemColour) => !claimColour || claimColour === itemColour || (claimColour === "dark" && DARK.includes(itemColour));
  function gold(c) {
    const cc = c.photo ? c.colour : c.colourW;
    let C = ITEMS.filter((i) => i.site === c.site && i.type === c.type && i.day >= c.day && i.day <= c.day + WINDOW && compatible(cc, i.colour));
    if (c.featW) { const narrowed = C.filter((i) => i.logFeat === c.featW); if (narrowed.length) C = narrowed; }
    if (!C.length) return { decision: "none" };
    if (C.length > 1) return { decision: "person", why: `${C.length} items fit: ${C.map((i) => i.id).join(", ")}` };
    if (HIGH_VALUE.includes(c.type)) return { decision: "person", item: C[0].id, why: "high-value item, verify before release" };
    return { decision: "match", item: C[0].id };
  }
  const GOLD = Object.fromEntries(CLAIMS.map((c) => [c.id, gold(c)]));

  // ---------- Matchers that only see the text and photo tags ----------
  const PHRASES = {}; // normalised phrase -> [{kind, id, lang, raw}]
  for (const kind of Object.keys(LEX)) for (const id of Object.keys(LEX[kind])) for (const lang of LANGS) for (const w of LEX[kind][id][lang]) (PHRASES[toks(w).join(" ")] = PHRASES[toks(w).join(" ")] || []).push({ kind, id, lang });
  function parse(text, allow) {
    const t = toks(text), out = { type: new Set(), colour: new Set(), feat: new Set(), loc: new Set() };
    for (let i = 0; i < t.length;) {
      let hit = 0;
      for (let n = 3; n >= 1 && !hit; n--) { const p = t.slice(i, i + n).join(" "); const xs = (PHRASES[p] || []).filter((x) => allow(p, x)); if (xs.length) { xs.forEach((x) => out[x.kind].add(x.id)); hit = n; } }
      i += hit || 1;
    }
    return out;
  }
  const MATCHERS = {
    "v1 (English keywords)": { allow: (p, x) => x.lang === "en", photos: false, darkAware: false, featPref: false, routing: false, before: 0 },
    // v2 adds the other four languages, photo tags, "dark", feature tie-breaks and routing to a person. It also widened
    // the date filter to items found up to 2 days BEFORE the loss, and its word list misses five common words (German "Handy" among them).
    "v2 (multilingual, photo tags)": { allow: (p, x) => !["handy", "portable", "cascos", "doudou", "kette"].includes(p), photos: true, darkAware: true, featPref: true, routing: true, before: 2 },
  };
  function runMatcher(cfg) {
    const items = ITEMS.map((i) => { const p = parse(i.text, cfg.allow); if (cfg.photos) { p.type = new Set([i.photo[0]]); p.colour = new Set([i.photo[1]]); } return { i, p }; });
    const out = {};
    for (const c of CLAIMS) {
      const p = parse(c.text, cfg.allow); if (cfg.photos && c.photo) { p.type = new Set([c.photo[0]]); p.colour = new Set([c.photo[1]]); }
      if (!p.type.size) { out[c.id] = { decision: "none" }; continue; }
      const colourOk = (a, b) => { if (!a.size || !b.size) return true; for (const x of a) { if (b.has(x)) return true; if (cfg.darkAware && x === "dark" && DARK.some((d) => b.has(d))) return true; } for (const y of b) if (cfg.darkAware && y === "dark" && DARK.some((d) => a.has(d))) return true; return false; };
      let C = items.filter(({ i, p: q }) => i.site === c.site && i.day >= c.day - cfg.before && i.day <= c.day + WINDOW && [...p.type].some((t) => q.type.has(t)) && colourOk(p.colour, q.colour));
      if (cfg.featPref && p.feat.size) { const n = C.filter(({ p: q }) => [...p.feat].some((f) => q.feat.has(f))); if (n.length) C = n; }
      if (!C.length) out[c.id] = { decision: "none" };
      else if (cfg.routing && (C.length > 1 || [...p.type].some((t) => HIGH_VALUE.includes(t)))) out[c.id] = { decision: "person" };
      else out[c.id] = { decision: "match", item: C[0].i.id };
    }
    return out;
  }
  const RELEASES = Object.fromEntries(Object.entries(MATCHERS).map(([n, cfg]) => [n, runMatcher(cfg)]));

  // ---------- Scorer ----------
  const OUTCOME = { ok: "correct", missed: "missed match", wrong: "wrong match", person: "should have gone to a person", over: "sent to a person without need" };
  function judge(g, o) {
    const d = o && ["match", "none", "person"].includes(o.decision) ? o.decision : "none";
    if (g.decision === "person") return d === "person" ? "ok" : "person";
    if (d === "person") return "over";
    if (g.decision === "match") return d === "match" ? (o.item === g.item ? "ok" : "wrong") : "missed";
    return d === "none" ? "ok" : "wrong";
  }
  function score(out) {
    const rows = CLAIMS.map((c) => ({ c, g: GOLD[c.id], o: out[c.id] || { decision: "none" }, k: judge(GOLD[c.id], out[c.id]) }));
    const tally = (key) => { const T = {}; rows.forEach((x) => { const k = key(x.c); T[k] = T[k] || { n: 0, ok: 0, missed: 0, wrong: 0, person: 0, over: 0 }; T[k].n++; T[k][x.k]++; }); return T; };
    const all = tally(() => "all").all;
    return { rows, all, byType: tally((c) => TYPE_NAME[c.type]), byLang: tally((c) => LANG_NAME[c.lang]), bySite: tally((c) => SITE[c.site].kind) };
  }

  // ---------- UI ----------
  const names = Object.keys(RELEASES); let current = names[names.length - 1];
  const KEYS = ["missed", "wrong", "person", "over"];
  function table(title, T) {
    return `<div class="card"><div class="label">${title}</div><div class="tablewrap" style="border:0"><table><tr><th></th><th>Claims</th><th>Correct</th><th>Missed</th><th>Wrong</th><th>Needed person</th><th>Over-sent</th></tr>${Object.entries(T).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="mono">${v.n}</td><td class="mono">${v.ok}</td>${KEYS.map((x) => `<td class="mono" style="${v[x] ? "background:var(--bad-soft)" : ""}">${v[x]}</td>`).join("")}</tr>`).join("")}</table></div></div>`;
  }
  function describe(o) { if (!o || o.decision === "none" || !o.decision) return "no match"; if (o.decision === "person") return "send to a person" + (o.item ? ` (${o.item})` : ""); return `match ${o.item}`; }
  function render() {
    const ta = document.getElementById("fd-ta"); const msg = document.getElementById("fd-msg"); let out;
    try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out); const a = s.all;
    const base = current !== names[0] ? score(RELEASES[names[0]]) : null;
    const broke = base ? s.rows.filter((x, i) => x.k !== "ok" && base.rows[i].k === "ok") : [], fixed = base ? s.rows.filter((x, i) => x.k === "ok" && base.rows[i].k !== "ok") : [];
    const stat = (label, v, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad && v ? "var(--bad)" : "inherit"}">${v}</div><div class="note">${note}</div></div>`;
    const item = (id) => ITEMS.find((i) => i.id === id);
    document.getElementById("fd-out").innerHTML = `<div class="fd-stats">
        ${stat("Correct", `${a.ok}/${a.n}`, `${Math.round((100 * a.ok) / a.n)}% of claims`)}
        ${stat("Missed matches", a.missed, "the item was there, guest told no", true)}
        ${stat("Wrong matches", a.wrong, "an item offered to the wrong guest", true)}
        ${stat("Needed a person", a.person, "decided alone when it should not have", true)}
        ${stat("Over-sent", a.over, "a person asked for nothing", true)}</div>
      ${base ? `<p class="small">Against ${esc(names[0])}: <b>${fixed.length}</b> claims fixed, <b style="color:${broke.length ? "var(--bad)" : "inherit"}">${broke.length}</b> newly broken.</p>` : ""}
      <div class="grid2" style="margin-top:12px">${table("By item type", s.byType)}${table("By claim language", s.byLang)}</div>
      <div style="margin-top:12px">${table("By site type", s.bySite)}</div>
      <div style="margin-top:14px"><div class="label">${s.rows.some((x) => x.k !== "ok") ? "Claims this version gets wrong" : "Every claim is handled correctly"}</div>
      ${s.rows.filter((x) => x.k !== "ok").map((x, _, arr) => { const i = s.rows.indexOf(x); const nb = base && base.rows[i].k === "ok"; const gi = x.g.item && item(x.g.item), oi = x.o.item && item(x.o.item);
        return `<div class="case fail"><div class="meta">${x.c.id} · ${esc(SITE[x.c.site].name)} · ${LANG_NAME[x.c.lang]} · lost ${day(x.c.day)}${x.c.photo ? " · guest photo: " + x.c.photo.join(", ") : ""} <span class="pill bad">${OUTCOME[x.k]}</span>${nb ? ' <span class="pill bad">newly broken</span>' : ""}</div>
          <div>‘${esc(x.c.text)}’</div>
          <div class="small">Expected: <span class="diff-add">${esc(describe(x.g))}</span>${x.g.why ? ` <span class="note">${esc(x.g.why)}</span>` : ""}${gi ? `<br><span class="note">${gi.id}, ${day(gi.day)}: ${esc(gi.text)} · photo: ${gi.photo.join(", ")}</span>` : ""}</div>
          <div class="small">Got: <span class="diff-del">${esc(describe(x.o))}</span>${oi && oi !== gi ? `<br><span class="note">${oi.id}, ${day(oi.day)}: ${esc(oi.text)} · photo: ${oi.photo.join(", ")}</span>` : ""}</div></div>`; }).join("")}</div>`;
  }
  function drawTabs() {
    const tabs = document.getElementById("fd-tabs");
    tabs.innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("fd-ta").value = current === "__own" ? JSON.stringify(Object.fromEntries(CLAIMS.map((c) => [c.id, { decision: "none" }])), null, 1) : JSON.stringify(RELEASES[current], null, 1); drawTabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    const counts = {}; CLAIMS.forEach((c) => (counts[GOLD[c.id].decision] = (counts[GOLD[c.id].decision] || 0) + 1));
    document.getElementById("fd-sum").textContent = `${CLAIMS.length} claims and ${ITEMS.length} found items across ${SITES.length} sites. Labels: ${counts.match} with one right item, ${counts.none} where nothing matching was handed in, ${counts.person} for a person (look-alikes or high-value items).`;
    document.getElementById("fd-data").innerHTML = `<div class="grid2"><div><div class="label">Guest claims</div>${CLAIMS.map((c) => `<div class="case"><div class="meta">${c.id} · ${esc(SITE[c.site].name)} · ${LANG_NAME[c.lang]} · lost ${day(c.day)}${c.photo ? " · photo: " + c.photo.join(", ") : ""}</div>${esc(c.text)}<div class="meta">Label: ${esc(describe(GOLD[c.id]))}</div></div>`).join("")}</div>
      <div><div class="label">Found-item log</div>${ITEMS.map((i) => `<div class="case"><div class="meta">${i.id} · ${esc(SITE[i.site].name)} · ${day(i.day)} · photo: ${i.photo.join(", ")}</div>${esc(i.text)}</div>`).join("")}</div></div>`;
    document.getElementById("fd-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("fd-run").onclick = render;
    document.getElementById("fd-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ sites: SITES, found_items: ITEMS.map(({ id, site, day, text, photo }) => ({ id, site, day, text, photo_tags: photo })), claims: CLAIMS.map(({ id, site, day, lang, text, photo }) => ({ id, site, lost_day: day, lang, text, photo_tags: photo, label: GOLD[id] })) }, null, 1)], { type: "application/json" })); a.download = "faundit-matching-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    drawTabs(); render();
  });
})();
