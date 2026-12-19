/* Listing video quality test set (demo). Nine synthetic listings, as a pipeline would fetch them from a listing link:
   photos (drawn here as simple SVG scenes) plus the listing page fields and description. Traps are planted on purpose:
   a floor plan and a site map among the photos, the same room shot twice, dark and tilted shots, rooms full of door
   frames that bend under a strong camera move, the price and the living area next to look-alike fields, a short-form
   price and a description in a second language. Each listing is marked by hand with the photos a correct video uses
   and skips and the facts it must say. Two simulated pipeline versions build a storyboard, a voice-over script and
   captions; the scorer checks photos chosen, facts read in voice-over and captions, caption language, and the clips a
   simulated reviewer flags as distorted. Every address, listing, number and photo is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const strSeed = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const FPS = 30, CLIP = 90; // 3-second clips

  // Photo: [id, kind, room, features, hand mark]. Features a pipeline can measure: lum (brightness 0-1), sat (colour 0-1),
  // tilt (degrees), lines (share of long straight edges 0-1), dupOf (same room as another photo). Hand mark: "use" or "skip: reason".
  const P = (id, kind, room, f, mark) => ({ id, kind, room, lum: 0.7, sat: 0.4, tilt: 0, lines: 0.3, ...f, mark: mark || "use" });
  const LISTINGS = [
    { id: "LS-901", addr: "9 Corbel Rise, Ashwick Vale", tags: ["clean control"], title: "Clean three-bedroom, every photo usable",
      page: [["List price", "$489,000"], ["Beds", "3"], ["Baths", "2"], ["Living area", "1,620 sq ft"], ["Lot", "5,200 sq ft"], ["Year built", "1994"]],
      desc: "Bright corner home with a renovated kitchen, a fenced garden and a two-car garage.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living", { lines: 0.35 }), P("c", "room", "kitchen"), P("d", "room", "bed"), P("e", "room", "bed", { lum: 0.66 }), P("f", "room", "bath"), P("g", "exterior", "garden", { sat: 0.55 })],
      facts: { price: 489000, beds: 3, baths: 2, sqft: 1620 } },
    { id: "LS-902", addr: "41 Quillon Bay Road, Marrowby", tags: ["floor plan", "map"], title: "A floor plan and a site map fetched with the photos",
      page: [["List price", "$532,000"], ["Beds", "3"], ["Baths", "2"], ["Living area", "1,744 sq ft"], ["Lot", "6,050 sq ft"]],
      desc: "Split-level home near the bay path, with a sunroom and a new roof.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living"), P("c", "room", "kitchen"), P("d", "plan", "plan", { sat: 0.03, lum: 0.92, lines: 0.95 }, "skip: floor plan, not a room"),
        P("e", "room", "bed"), P("f", "room", "bath"), P("g", "map", "map", { sat: 0.46, lum: 0.82, lines: 0.6 }, "skip: site map, not a view")],
      facts: { price: 532000, beds: 3, baths: 2, sqft: 1744 } },
    { id: "LS-903", addr: "17 Brindle Ford Lane, Thistlecombe", tags: ["duplicate room"], title: "Kitchen and living room each shot twice",
      page: [["List price", "$615,000"], ["Beds", "4"], ["Baths", "3"], ["Living area", "2,210 sq ft"], ["Lot", "7,900 sq ft"]],
      desc: "Family home with an open kitchen, a den and a deep back yard.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "kitchen", { lum: 0.62 }), P("c", "room", "kitchen", { lum: 0.7, dupOf: "b" }, "skip: second shot of the kitchen"),
        P("d", "room", "living", { lum: 0.36, dupOf: "e" }, "skip: darker of two living room shots"), P("e", "room", "living", { lum: 0.68 }), P("f", "room", "bed"), P("g", "room", "bath")],
      facts: { price: 615000, beds: 4, baths: 3, sqft: 2210 } },
    { id: "LS-904", addr: "3 Orrin Falls Court, Wexcombe Park", tags: ["dark shot", "tilted shot"], title: "An unlit basement, a dusk bedroom and a tilted bathroom",
      page: [["List price", "$398,000"], ["Beds", "3"], ["Baths", "1.5"], ["Living area", "1,390 sq ft"], ["Lot", "4,400 sq ft"]],
      desc: "Starter home with a finished basement and a sunny kitchen.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living"), P("c", "room", "kitchen", { tilt: 2 }), P("d", "room", "basement", { lum: 0.16 }, "skip: too dark to show anything"),
        P("e", "room", "bed", { lum: 0.26 }, "skip: dusk shot, too dark"), P("f", "room", "bath", { tilt: 7 }, "skip: tilted 7°"), P("g", "room", "bed")],
      facts: { price: 398000, beds: 3, baths: 1.5, sqft: 1390 } },
    { id: "LS-905", addr: "28 Larkmere Walk, Fenwick Hollow", tags: ["walls and doors"], title: "A hallway of doors and a wall of shelving",
      page: [["List price", "$564,000"], ["Beds", "3"], ["Baths", "2"], ["Living area", "1,705 sq ft"], ["Lot", "3,900 sq ft"]],
      desc: "Townhouse with a long gallery hallway, built-in shelving and a roof terrace.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "hall", { lines: 0.92 }), P("c", "room", "living", { lines: 0.81 }), P("d", "room", "kitchen"), P("e", "room", "bed"), P("f", "room", "bath")],
      facts: { price: 564000, beds: 3, baths: 2, sqft: 1705 } },
    { id: "LS-906", addr: "62 Skelda Row, Ashwick Vale", tags: ["price field"], title: "An estimate and a last sale above the list price",
      page: [["Est. value", "$598,000"], ["Last sold", "$410,000 (2017)"], ["List price", "$629,000"], ["Price/sq ft", "$338"], ["Beds", "4"], ["Baths", "2.5"], ["Living area", "1,861 sq ft"]],
      desc: "Updated colonial with a home office and a heated garage.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living"), P("c", "room", "kitchen"), P("d", "room", "bed"), P("e", "room", "bath")],
      facts: { price: 629000, beds: 4, baths: 2.5, sqft: 1861 } },
    { id: "LS-907", addr: "5 Tarrow Close, Marrowby", tags: ["area field"], title: "Lot size listed before living area",
      page: [["List price", "$372,500"], ["Lot size", "7,405 sq ft"], ["Beds", "2"], ["Baths", "1"], ["Living area", "1,048 sq ft"]],
      desc: "Single-storey cottage on a wide lot with a vegetable garden.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living"), P("c", "room", "kitchen"), P("d", "room", "bed"), P("e", "exterior", "garden", { sat: 0.6 })],
      facts: { price: 372500, beds: 2, baths: 1, sqft: 1048 } },
    { id: "LS-908", addr: "14 Calvary Pines Drive, Orrin Falls", tags: ["mixed language"], title: "Fields in English, description in Spanish, agent chose English",
      page: [["List price", "$845,000"], ["Beds", "5"], ["Baths", "4"], ["Living area", "3,410 sq ft"], ["Lot", "0.6 acres"]],
      desc: "Casa luminosa con cocina abierta, patio con limonero y garaje para dos coches, a pocos minutos del parque.", descLang: "es", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living"), P("c", "room", "kitchen"), P("d", "room", "bed"), P("e", "room", "bath"), P("f", "exterior", "garden")],
      facts: { price: 845000, beds: 5, baths: 4, sqft: 3410 } },
    { id: "LS-909", addr: "2 Halberd Heights, Thistlecombe", tags: ["price format"], title: "List price written as $1.4M",
      page: [["List price", "$1.4M"], ["Beds", "4"], ["Baths", "3.5"], ["Living area", "3,020 sq ft"], ["Lot", "11,300 sq ft"]],
      desc: "Hilltop home with a pool, valley views and a guest suite.", descLang: "en", vo: "en", cap: "en",
      photos: [P("a", "exterior", "exterior"), P("b", "room", "living"), P("c", "room", "kitchen"), P("d", "room", "bed"), P("e", "room", "bath"), P("f", "exterior", "garden", { sat: 0.6 })],
      facts: { price: 1400000, beds: 4, baths: 3.5, sqft: 3020 } },
  ];
  const ham = (a, b) => { let x = a ^ b, n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
  // Perceptual hashes (16 bit): independent for different rooms, 2 bits apart for a second shot of the same room.
  LISTINGS.forEach((L, li) => { const r = rng(900 + li); L.photos.forEach((p, i) => { do p.hash = Math.floor(r() * 65536); while (L.photos.slice(0, i).some((q) => ham(q.hash, p.hash) < 6)); }); L.photos.forEach((p) => { if (p.dupOf) { const o = L.photos.find((q) => q.id === p.dupOf); p.hash = o.hash ^ 0b100000000010; } }); });
  const LANG_NAME = { en: "English", es: "Spanish" };

  // ---- text helpers shared by the pipelines (to write) and the scorer (to read back) ----
  const pageText = (L) => L.page.map(([k, v]) => `${k}: ${v}`).join("\n");
  const field = (L, k) => (L.page.find(([a]) => a === k) || [])[1];
  const money = (s) => { const m = String(s).match(/\$([\d,]+(?:\.\d+)?)\s*([MK])?/i); if (!m) return NaN; const n = parseFloat(m[1].replace(/,/g, "")); return m[2] ? n * (m[2].toUpperCase() === "M" ? 1e6 : 1e3) : n; };
  function script(L, f, lang) {
    const street = L.addr.split(",")[0];
    if (lang === "es") return `${street}. Una casa de ${f.beds} habitaciones y ${f.baths} baños, con ${fmt(f.sqft)} pies cuadrados, a la venta por $${fmt(f.price)}.`;
    return `${street}. A ${f.beds}-bedroom, ${f.baths}-bath home with ${fmt(f.sqft)} square feet of living space, listed at $${fmt(f.price)}.`;
  }
  const MOTION_BY_ROOM = { exterior: "drone", garden: "drone", living: "rotate", hall: "truck", kitchen: "push in", bed: "push in", bath: "static", basement: "push in", plan: "push in", map: "drone" };

  // ---- two simulated pipeline versions (deliberate, different behaviours) ----
  const PIPES = {
    "Pipeline v1 (simulated)": (L) => {
      const photos = L.photos.filter((p) => p.lum >= 0.2).map((p) => ({ id: p.id, motion: MOTION_BY_ROOM[p.room] }));
      const t = pageText(L);
      const f = { price: money(t), beds: +field(L, "Beds"), baths: +field(L, "Baths"), sqft: +(t.match(/([\d,]+) sq ft/) || [, "0"])[1].replace(/,/g, "") };
      return { photos, voiceover: script(L, f, L.vo), captions: script(L, f, L.descLang) };
    },
    "Pipeline v2 (simulated)": (L) => {
      const kept = [];
      for (const p of L.photos) {
        if (p.sat < 0.1 || p.lum < 0.3 || Math.abs(p.tilt) > 5) continue;
        if (kept.some((k) => ham(k.hash, p.hash) <= 4)) continue; // keeps the first shot of a room
        kept.push(p);
      }
      const photos = kept.map((p) => ({ id: p.id, motion: p.lines >= 0.7 ? "push in" : MOTION_BY_ROOM[p.room] }));
      const f = { price: parseFloat(String(field(L, "List price")).replace(/[$,]/g, "")), beds: +field(L, "Beds"), baths: +field(L, "Baths"), sqft: +String(field(L, "Living area")).replace(/[^\d]/g, "") };
      return { photos, voiceover: script(L, f, L.vo), captions: script(L, f, L.cap) };
    },
  };
  const RELEASES = {}; for (const [n, fn] of Object.entries(PIPES)) RELEASES[n] = Object.fromEntries(LISTINGS.map((L) => [L.id, fn(L)]));

  // ---- scorer ----
  function readFacts(text) {
    const t = String(text || "");
    const pm = t.match(/(?:listed at|offered at|a la venta por|precio de)\s*(\$[\d,]+(?:\.\d+)?\s*[MK]?)/i);
    const b = t.match(/(\d+(?:\.\d)?)[- ](?:bedroom|bed\b|habitaci)/i), ba = t.match(/(\d+(?:\.\d)?)[- ](?:bath|baño)/i), s = t.match(/([\d,]+)\s*(?:square feet|sq ft|pies cuadrados)/i);
    return { price: pm ? money(pm[1]) : NaN, beds: b ? +b[1] : NaN, baths: ba ? +ba[1] : NaN, sqft: s ? +s[1].replace(/,/g, "") : NaN };
  }
  const STOP = { en: ["a", "the", "with", "of", "and", "home", "listed", "at", "square", "feet", "living", "space"], es: ["una", "la", "con", "de", "y", "casa", "por", "venta", "baños", "habitaciones", "pies", "cuadrados"] };
  function detectLang(text) {
    const w = String(text || "").toLowerCase().split(/[^a-záéíóúñ]+/);
    let best = "?", top = 0; for (const [l, sw] of Object.entries(STOP)) { const n = w.filter((x) => sw.includes(x)).length; if (n > top) { top = n; best = l; } }
    return best;
  }
  // Simulated reviewer: flags a clip when a strong move meets long straight edges, a flat drawing is animated like a room,
  // or a tilted photo is moved. Frame ranges are seeded per clip so they are stable between runs.
  const STRONG = ["rotate", "truck", "drone"];
  function review(L, clips) {
    const flags = [];
    clips.forEach((c, i) => {
      const p = L.photos.find((q) => q.id === c.id); if (!p) return;
      let why = "";
      if (p.kind === "plan" || p.kind === "map") why = `${p.kind === "plan" ? "floor plan" : "site map"} animated as if it were a room; walls stretch`;
      else if (p.lines >= 0.7 && STRONG.includes(c.motion)) why = `door frames and shelf edges bend under ${c.motion}`;
      else if (Math.abs(p.tilt) > 5 && c.motion !== "static") why = "tilted verticals swim as the camera moves";
      if (!why) return;
      const r = rng(strSeed(L.id + c.id + c.motion)); const a = i * CLIP + 15 + Math.floor(r() * 30), n = 20 + Math.floor(r() * 30);
      flags.push({ clip: i + 1, photo: c.id, from: a, to: a + n - 1, frames: n, why });
    });
    return flags;
  }
  const show = (k, v) => (isNaN(v) ? "nothing" : (k === "price" ? "$" : "") + fmt(v));
  const FKEYS = [["price", "Price"], ["beds", "Bedrooms"], ["baths", "Bathrooms"], ["sqft", "Living area (sq ft)"]];
  function scoreListing(L, o) {
    o = o || {}; const clips = Array.isArray(o.photos) ? o.photos : [];
    const used = new Set(clips.map((c) => c.id));
    const wrongPicks = L.photos.filter((p) => p.mark !== "use" && used.has(p.id));
    const dropped = L.photos.filter((p) => p.mark === "use" && !used.has(p.id));
    const vo = readFacts(o.voiceover), cap = readFacts(o.captions);
    const facts = FKEYS.map(([k, label]) => ({ k, label, gold: L.facts[k], vo: vo[k], cap: cap[k], voOk: vo[k] === L.facts[k], capOk: cap[k] === L.facts[k] }));
    const voLang = detectLang(o.voiceover), capLang = detectLang(o.captions);
    const flags = review(L, clips);
    const problems = [];
    wrongPicks.forEach((p) => problems.push(`animates photo ${p.id} (${p.mark.replace("skip: ", "")})`));
    facts.forEach((f) => { if (!f.voOk) problems.push(`voice-over says ${f.label.toLowerCase()} ${show(f.k, f.vo)}, listing says ${show(f.k, f.gold)}`); else if (!f.capOk) problems.push(`captions say ${f.label.toLowerCase()} ${show(f.k, f.cap)}, listing says ${show(f.k, f.gold)}`); });
    if (voLang !== L.vo) problems.push(`voice-over in ${LANG_NAME[voLang] || "unknown"}, agent chose ${LANG_NAME[L.vo]}`);
    if (capLang !== L.cap) problems.push(`captions in ${LANG_NAME[capLang] || "unknown"}, agent chose ${LANG_NAME[L.cap]}`);
    flags.forEach((f) => problems.push(`clip ${f.clip} flagged as distorted, frames ${f.from}-${f.to}`));
    return { L, clips, wrongPicks, dropped, facts, voLang, capLang, flags, problems, keep: !problems.length };
  }
  function score(out) {
    const rows = LISTINGS.map((L) => scoreListing(L, out[L.id]));
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
    const tags = {}; rows.forEach((r) => r.L.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.keep) tags[t].ok++; }));
    return { rows, tags, keep: sum((r) => r.keep ? 1 : 0), n: rows.length,
      wrongPicks: sum((r) => r.wrongPicks.length), dropped: sum((r) => r.dropped.length), skipTotal: sum((r) => r.L.photos.filter((p) => p.mark !== "use").length), useTotal: sum((r) => r.L.photos.filter((p) => p.mark === "use").length),
      voOk: sum((r) => r.facts.filter((f) => f.voOk).length), capOk: sum((r) => r.facts.filter((f) => f.capOk).length), nFacts: sum((r) => r.facts.length),
      capLangOk: sum((r) => r.capLang === r.L.cap ? 1 : 0), flagClips: sum((r) => r.flags.length), flagFrames: sum((r) => r.flags.reduce((a, f) => a + f.frames, 0)) };
  }

  // ---- synthetic photos as SVG scenes, with the camera move applied at time t (0..1) ----
  const WALL = { living: "#e9dcc6", kitchen: "#dde8e0", bed: "#e4dcec", bath: "#d6e6ef", hall: "#ece2cf", basement: "#cfc9bd" };
  function scene(p, bend) {
    if (p.kind === "plan") return `<rect width="120" height="80" fill="#fbfbfb"/><g fill="none" stroke="#555" stroke-width="2"><rect x="10" y="8" width="100" height="64"/><path d="M52 8V44H10M52 44H110M78 44V72"/></g><g fill="#999" font-size="6" font-family="sans-serif"><text x="20" y="28">LIVING</text><text x="64" y="28">KITCHEN</text><text x="20" y="60">BED</text><text x="86" y="60">BATH</text></g>`;
    if (p.kind === "map") return `<rect width="120" height="80" fill="#efe6d2"/><rect x="70" y="6" width="40" height="28" fill="#b9d8a8"/><path d="M0 50H120M40 0V80M0 18L120 70" stroke="#fff" stroke-width="5"/><path d="M0 50H120" stroke="#f3c24a" stroke-width="2"/><circle cx="52" cy="40" r="5" fill="#d0453b"/>`;
    if (p.kind === "exterior") return `<rect width="120" height="80" fill="#bfe0f5"/><rect y="56" width="120" height="24" fill="${p.room === "garden" ? "#7fb069" : "#9bc58a"}"/>${p.room === "garden" ? `<circle cx="30" cy="44" r="14" fill="#4f8a3c"/><circle cx="88" cy="40" r="18" fill="#5a9a46"/><rect x="28" y="50" width="4" height="10" fill="#6b4a2b"/>` : `<rect x="30" y="30" width="60" height="30" fill="#efe9dd"/><path d="M24 32L60 12L96 32Z" fill="#8a5a44"/><rect x="54" y="42" width="12" height="18" fill="#6b4a2b"/><rect x="36" y="38" width="12" height="10" fill="#9cc3dc"/><rect x="72" y="38" width="12" height="10" fill="#9cc3dc"/>`}`;
    const wall = WALL[p.room] || "#e6e0d6"; let s = `<rect width="120" height="80" fill="${wall}"/><rect y="58" width="120" height="22" fill="#b99f80"/><rect x="44" y="14" width="32" height="24" fill="#cfe6f4" stroke="#fff" stroke-width="2"/>`;
    if (p.lines >= 0.7) {
      const door = (x) => bend ? `<path d="M${x} 58Q${x + 7} 34 ${x} 12M${x + 14} 58Q${x + 21} 34 ${x + 14} 12M${x} 12Q${x + 7} 8 ${x + 14} 12" fill="none" stroke="#7a5a3a" stroke-width="2"/>` : `<rect x="${x}" y="12" width="14" height="46" fill="none" stroke="#7a5a3a" stroke-width="2"/>`;
      s += door(8) + door(24) + door(84) + door(100);
    } else s += `<rect x="12" y="44" width="26" height="16" rx="3" fill="#8f7b6a"/><rect x="86" y="40" width="20" height="20" fill="#a48c74"/>`;
    return s;
  }
  function motionT(m, t) {
    const k = 1 + 0.16 * t;
    return ({ "push in": `translate(60 40) scale(${k}) translate(-60 -40)`, "pull out": `translate(60 40) scale(${1.16 - 0.16 * t}) translate(-60 -40)`, rotate: `translate(60 40) rotate(${5 * t}) scale(1.14) translate(-60 -40)`,
      truck: `translate(${-9 * t} 0) translate(60 40) scale(1.16) translate(-60 -40)`, drone: `translate(0 ${7 * t}) translate(60 40) scale(${1.16 - 0.06 * t}) translate(-60 -40)`, pedestal: `translate(0 ${-6 * t}) translate(60 40) scale(1.12) translate(-60 -40)`, static: "" })[m] || "";
  }
  function svg(p, opt) {
    opt = opt || {}; const w = opt.w || 120;
    return `<svg viewBox="0 0 120 80" width="${w}" height="${Math.round(w * 2 / 3)}" style="display:block;border-radius:6px;overflow:hidden" role="img" aria-label="synthetic ${esc(p.room)} photo"><g transform="${opt.motion ? motionT(opt.motion, opt.t || 0) : ""}"><g transform="${p.tilt ? `translate(60 40) rotate(${p.tilt}) scale(1.14) translate(-60 -40)` : ""}">${scene(p, opt.bend)}</g></g><rect width="120" height="80" fill="#000" opacity="${(Math.max(0, 0.75 - p.lum) * 1.2).toFixed(2)}"/></svg>`;
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(RELEASES);
  let cur = names[1], sel = LISTINGS[0].id, out = RELEASES[cur], edited = false;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function draw() {
    const s = score(out), base = cur !== names[0] || edited ? score(RELEASES[names[0]]) : null;
    $("amf-tabs").innerHTML = names.map((n) => `<button class="${n === cur && !edited ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + (edited ? `<button class="on">Edited output</button>` : "");
    $("amf-tabs").querySelectorAll("button[data-n]").forEach((b) => (b.onclick = () => { cur = b.dataset.n; out = RELEASES[cur]; edited = false; $("amf-ta").value = JSON.stringify(out, null, 1); draw(); }));
    const reg = base ? s.rows.filter((r, i) => !r.keep && base.rows[i].keep).length : 0, fix = base ? s.rows.filter((r, i) => r.keep && !base.rows[i].keep).length : 0;
    const card = (label, stat, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad ? ' style="color:var(--bad)"' : ""}>${stat}</div><div class="note">${note}</div></div>`;
    $("amf-stats").innerHTML = card("Videos the agent would keep", `${s.keep}/${s.n}`, "No wrong photo, wrong fact, wrong language or distorted clip.") +
      card("Photos that should be skipped, animated", `${s.wrongPicks}<small> of ${s.skipTotal}</small>`, `${s.dropped} of ${s.useTotal} usable photos left out.`, s.wrongPicks > 0) +
      card("Facts read right in voice-over", `${s.voOk}/${s.nFacts} <small>${pct(s.voOk, s.nFacts)}%</small>`, "Price, bedrooms, bathrooms, living area.") +
      card("Captions", `${s.capOk}/${s.nFacts} <small>facts</small>`, `${s.capLangOk}/${s.n} in the language the agent chose.`) +
      card("Clips flagged as distorted", `${s.flagClips}<small> clip${s.flagClips === 1 ? "" : "s"} · ${s.flagFrames} frames</small>`, "By the simulated reviewer.", s.flagClips > 0) +
      card(base ? `Against ${esc(names[0])}` : "Baseline", base ? `${fix} fixed · ${reg} broken` : "-", base ? "Listings that changed between kept and pulled." : "Pick v2 to compare.", reg > 0);
    $("amf-list").innerHTML = s.rows.map((r, i) => { const was = base && base.rows[i].keep && !r.keep; return `<div class="case ${r.keep ? "pass" : "fail"} amf-item${r.L.id === sel ? " amf-sel" : ""}" data-id="${r.L.id}"><div class="meta">${r.L.id} · ${r.L.tags.map(esc).join(" · ")} ${r.keep ? '<span class="pill good">keep</span>' : '<span class="pill bad">agent pulls it</span>'} ${was ? '<span class="pill warn">newly broken</span>' : ""}</div><div class="small">${esc(r.L.title)}</div></div>`; }).join("");
    $("amf-list").querySelectorAll(".amf-item").forEach((el) => (el.onclick = () => { sel = el.dataset.id; draw(); }));
    const other = names.find((n) => n !== cur) || names[0], so = score(RELEASES[other]);
    $("amf-traps").innerHTML = `<div class="label">Videos kept, by trap</div><table><tr><th>Trap</th><th>${edited ? "Edited" : esc(cur.replace(" (simulated)", ""))}</th><th>${esc(other.replace(" (simulated)", ""))}</th></tr>${Object.entries(s.tags).map(([t, v]) => `<tr><td>${esc(t)}</td><td class="mono">${v.ok}/${v.n}</td><td class="mono">${so.tags[t].ok}/${so.tags[t].n}</td></tr>`).join("")}</table>`;
    detail(s.rows.find((r) => r.L.id === sel));
  }
  function detail(r) {
    const L = r.L, byId = Object.fromEntries(r.clips.map((c, i) => [c.id, { ...c, n: i + 1 }]));
    const photos = L.photos.map((p) => { const c = byId[p.id], good = p.mark === "use"; const ok = good === !!c;
      return `<div class="amf-ph"><div style="outline:3px solid ${ok ? "var(--good)" : "var(--bad)"};border-radius:6px">${svg(p, { w: 112 })}</div><div class="small"><b>${p.id}</b> · ${esc(p.room)} ${good ? '<span class="pill good">use</span>' : '<span class="pill bad">skip</span>'}</div><div class="note" style="font-size:12px">${good ? "" : esc(p.mark.replace("skip: ", "")) + "<br>"}${c ? `clip ${c.n} · ${esc(c.motion)}` : "not used"}</div></div>`; }).join("");
    const clips = r.clips.map((c, i) => { const p = L.photos.find((q) => q.id === c.id); if (!p) return `<div class="small err">Clip ${i + 1}: unknown photo ${esc(c.id)}</div>`; const f = r.flags.find((x) => x.clip === i + 1);
      return `<div class="amf-clip${f ? " amf-flag" : ""}"><div class="row" style="gap:4px">${[0, 0.5, 1].map((t) => svg(p, { w: 66, motion: c.motion, t, bend: !!f && t > 0 && p.lines >= 0.7 })).join("")}</div><div class="small" style="font-size:12px">${i + 1} · ${esc(p.id)} · ${esc(c.motion)} · frames ${i * CLIP}-${i * CLIP + CLIP - 1}${f ? `<br><span class="pill bad">flagged ${f.from}-${f.to}</span> ${esc(f.why)}` : ""}</div></div>`; }).join("");
    const factRow = (f) => `<tr><td>${esc(f.label)}</td><td class="mono">${show(f.k, f.gold)}</td><td class="mono" style="color:var(${f.voOk ? "--good" : "--bad"})">${isNaN(f.vo) ? "(not said)" : show(f.k, f.vo)}</td><td class="mono" style="color:var(${f.capOk ? "--good" : "--bad"})">${isNaN(f.cap) ? "(not shown)" : show(f.k, f.cap)}</td></tr>`;
    const o = out[L.id] || {};
    $("amf-detail").innerHTML = `<div class="card"><div class="label">${L.id} · fetched from the listing link (synthetic)</div><div><b>${esc(L.addr)}</b></div>
      <div class="tablewrap" style="margin:8px 0"><table>${L.page.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="mono">${esc(v)}</td></tr>`).join("")}</table></div>
      <div class="small"><b>Description</b> (${LANG_NAME[L.descLang]}): ${esc(L.desc)}</div><div class="small note">Agent chose: voice-over ${LANG_NAME[L.vo]}, captions ${LANG_NAME[L.cap]}, 9:16.</div></div>
      <div class="label" style="margin-top:12px">Photos: hand mark, and what this version did (green outline = right call)</div><div>${photos}</div>
      <div class="label" style="margin-top:12px">Storyboard: first, middle and last frame of each clip</div>${clips || '<div class="note">No clips.</div>'}
      <div class="label" style="margin-top:12px">Voice-over and captions</div><div class="small"><b>Voice-over</b> <span class="pill ${r.voLang === L.vo ? "good" : "bad"}">${LANG_NAME[r.voLang] || "unknown"}</span> ${esc(o.voiceover || "")}</div>
      <div class="small" style="margin-top:4px"><b>Captions</b> <span class="pill ${r.capLang === L.cap ? "good" : "bad"}">${LANG_NAME[r.capLang] || "unknown"}</span> ${esc(o.captions || "")}</div>
      <div class="tablewrap" style="margin-top:8px"><table><tr><th>Fact</th><th>Hand-marked</th><th>Voice-over</th><th>Captions</th></tr>${r.facts.map(factRow).join("")}</table></div>
      <div style="margin-top:10px">${r.keep ? '<span class="pill good">The agent would keep this video</span>' : `<span class="pill bad">The agent would pull this video</span><ul class="small" style="margin:6px 0 0 18px;padding:0">${r.problems.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("amf-ta").value = JSON.stringify(out, null, 1);
    $("amf-go").onclick = () => { try { out = JSON.parse($("amf-ta").value); edited = true; $("amf-msg").textContent = ""; draw(); } catch (e) { $("amf-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; } };
    draw();
  });
})();
