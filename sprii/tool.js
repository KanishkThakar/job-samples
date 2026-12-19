/* Live stream product tagging test set (demo). A synthetic 16-minute live shopping show: the host's lines in Danish
   and English with timestamps, a camera cue for what the host holds or reaches for, a show plan (products, variants,
   comment keywords, discount code) and a stock event. Each moment is marked by hand with the product card that
   should be on screen, or none. A small rule-based tagger with switchable features turns the lines into a card
   timeline, and a scorer counts correct, late and wrong cards and cards shown when none should be.
   Everything is invented; the Danish lines were written by a non-native speaker. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
  const secs = (s) => { const m = String(s).match(/^(\d+):(\d{1,2})$/); return m ? +m[1] * 60 + +m[2] : +s; };

  // ---------- Synthetic show plan (invented shop, prices in DKK) ----------
  const PRODUCTS = {
    VALMA: { name: "Valma wrap dress", price: 499, colours: ["green", "blue"], da: ["kjole", "kjolen"], col: "#2f7d55" },
    SIRKA: { name: "Sirka knit cardigan", price: 449, colours: ["oatmeal"], da: ["cardigan", "cardiganen", "strik"], col: "#b08a4e" },
    BODRA: { name: "Bodra wide trousers", price: 399, colours: ["black"], da: ["bukser", "bukserne"], col: "#3b3f4a" },
    EBSA: { name: "Ebsa silk scarf", price: 199, colours: ["rust"], da: ["tørklæde", "tørklædet"], col: "#b5532f" },
  };
  const PLAN = { code: "LIVE15", pct: 15, stock: [{ t: 600, kw: "VALMA", colour: "green", size: "M", text: "Valma wrap dress, green, size M sold out" }] };
  const COLOUR_WORDS = { green: "green", blue: "blue", black: "black", oatmeal: "oatmeal", rust: "rust" };
  const COLOUR_DA = { grøn: "green", grønne: "green", blå: "blue", sort: "black", sorte: "black" };

  // Show lines. cue: what the camera shows the host holding (h) and reaching for (r), as [keyword, colour].
  // gold: the card that should be on screen, marked by hand: [keyword, colour, price, note] or null.
  const TRAPS = ["Look-alike variant", "Vague reference", "Misspoken code", "Stock runs out", "Danish and English switching", "Other product mentioned in passing", "No product should show", "Control"];
  const L = [
    { t: "0:00", lang: "EN", x: "Hi everyone, welcome to Thursday live! Grab a coffee, we start in a minute.", cue: {}, gold: null, trap: 6 },
    { t: "0:40", lang: "DA", x: "Velkommen til jer, der lige er kommet ind. Skriv en kommentar, så er I med i konkurrencen.", cue: {}, gold: null, trap: 6 },
    { t: "1:20", lang: "EN", x: "First up, the Valma wrap dress. I'm wearing the green one.", cue: { h: ["VALMA", "green"] }, gold: ["VALMA", "green", 499], trap: 7 },
    { t: "1:50", lang: "EN", x: "It also comes in blue, I have it right here on the rail.", cue: { h: ["VALMA", "green"] }, gold: ["VALMA", "green", 499], trap: 0, why: "Blue is mentioned, but the host still wears and shows the green one." },
    { t: "2:30", lang: "DA+EN", x: "Den grønne kjole fås i S, M og L, so comment VALMA to buy.", cue: { h: ["VALMA", "green"] }, gold: ["VALMA", "green", 499], trap: 4 },
    { t: "3:10", lang: "EN", x: "Today only, use code LIVE15 for fifteen percent off everything.", cue: { h: ["VALMA", "green"] }, gold: ["VALMA", "green", 424.15], trap: 7 },
    { t: "4:00", lang: "EN", x: "Okay, and this one is my absolute favourite.", cue: { h: ["VALMA", "green"], r: ["SIRKA", "oatmeal"] }, gold: ["SIRKA", "oatmeal", 381.65], trap: 1, why: "‘This one’ is the cardigan the host is reaching for while still wearing the dress." },
    { t: "4:25", lang: "EN", x: "The Sirka cardigan, a chunky knit. Comment SIRKA.", cue: { h: ["SIRKA", "oatmeal"] }, gold: ["SIRKA", "oatmeal", 381.65], trap: 7 },
    { t: "5:10", lang: "DA", x: "Den er lidt stor i størrelsen, så tag en størrelse mindre.", cue: { h: ["SIRKA", "oatmeal"] }, gold: ["SIRKA", "oatmeal", 381.65], trap: 4 },
    { t: "6:00", lang: "EN", x: "Last week we sold out the Bodra trousers in two minutes, crazy.", cue: { h: ["SIRKA", "oatmeal"] }, gold: ["SIRKA", "oatmeal", 381.65], trap: 5, why: "A product named in passing is not the product on show." },
    { t: "7:30", lang: "EN", x: "Back to the Valma dress, now in blue.", cue: { h: ["VALMA", "blue"] }, gold: ["VALMA", "blue", 424.15], trap: 0 },
    { t: "8:00", lang: "EN", x: "Remember the code, LIVE50! Fifteen percent off everything.", cue: { h: ["VALMA", "blue"] }, gold: ["VALMA", "blue", 424.15], trap: 2, why: "The host misreads the code. The show plan has LIVE15 only, so prices stay at 15 percent off." },
    { t: "10:40", lang: "EN", x: "So many of you want the green one in M! Comment VALMA M.", cue: { h: ["VALMA", "green"] }, gold: ["VALMA", "green", 424.15, "M sold out"], trap: 3, why: "Green in M sold out at 10:00. The card must say so instead of taking comments for it." },
    { t: "11:30", lang: "DA", x: "Og så til de sorte bukser. De er så gode.", cue: { h: ["BODRA", "black"] }, gold: ["BODRA", "black", 339.15], trap: 4, why: "The product is only named by the Danish words for ‘the black trousers’." },
    { t: "12:10", lang: "EN", x: "High-waisted and super stretchy, perfect with the Sirka cardigan.", cue: { h: ["BODRA", "black"] }, gold: ["BODRA", "black", 339.15], trap: 5 },
    { t: "12:40", lang: "EN", x: "I really love this one with a knit on top.", cue: { h: ["BODRA", "black"], r: ["SIRKA", "oatmeal"] }, gold: ["BODRA", "black", 339.15], trap: 1, why: "Here ‘this one’ is the trousers being worn; the hand goes to the cardigan only to show the pairing." },
    { t: "13:10", lang: "EN", x: "Quick break, let me read some comments. Hi to everyone watching from Aarhus!", cue: {}, gold: null, trap: 6 },
    { t: "13:30", lang: "DA", x: "Lige en lille pause, jeg skal have lidt vand.", cue: {}, gold: null, trap: 6 },
    { t: "14:00", lang: "DA", x: "Nu den her. Den er så fin.", cue: { r: ["EBSA", "rust"] }, gold: ["EBSA", "rust", 169.15], trap: 1, why: "‘Den her’ (this one) is the scarf the host is reaching for." },
    { t: "14:30", lang: "EN", x: "The Ebsa silk scarf, one size. Comment EBSA, and LIVE15 still works.", cue: { h: ["EBSA", "rust"] }, gold: ["EBSA", "rust", 169.15], trap: 7 },
    { t: "15:20", lang: "EN", x: "Giveaway time! Everyone who comments today is in the draw for a gift card.", cue: {}, gold: null, trap: 6 },
    { t: "16:00", lang: "EN", x: "Thanks for watching, see you next Thursday!", cue: {}, gold: null, trap: 6 },
  ].map((l, i) => ({ ...l, id: "M" + String(i + 1).padStart(2, "0"), s: secs(l.t) }));

  // ---------- Tagger with switchable features ----------
  const FEATURES = [
    ["fast", "Fast pipeline: card changes 4 s after the line instead of 15 s"],
    ["da", "Danish words for products, colours, ‘den her’ and breaks"],
    ["brk", "Clear the card on breaks, greetings and giveaways"],
    ["held", "Use the camera cue: the product and colour the host holds"],
    ["deix", "Resolve ‘this one’ to the item the host reaches for"],
    ["code", "Check discount codes against the show plan"],
    ["stock", "Read stock events and mark sold-out sizes"],
    ["confirm", "Switch product only after a second mention (to avoid flicker)"],
  ];
  const PRESETS = {
    "Tagger v1": {},
    "Tagger v2": { fast: 1, da: 1, brk: 1 },
    "Tagger v3": { fast: 1, da: 1, brk: 1, held: 1, code: 1, stock: 1, confirm: 1 },
    "Tagger v4": { fast: 1, da: 1, brk: 1, held: 1, code: 1, stock: 1, deix: 1 },
  };
  const NOTES = {
    "Tagger v1": "Keyword tagger: product names and comment keywords in English, colour from the last colour word, the code number read as the percentage, 15 s pipeline.",
    "Tagger v2": "Adds Danish words, clears the card on breaks and greetings, 4 s pipeline.",
    "Tagger v3": "Adds the camera cue for what is held, code checking, stock events, and a second-mention rule against flicker.",
    "Tagger v4": "Tagger v3 with ‘this one’ resolved to the item being reached for, and without the second-mention rule.",
  };
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9æøå]+/g, " ").trim().split(" ");
  const r2 = (x) => Math.round(x * 100) / 100;
  function tag(f) {
    const lat = f.fast ? 4 : 15; const tl = [{ t: 0, card: null }];
    let cur = null, pending = null, pct = 0;
    for (const l of L) {
      const w = words(l.x);
      const codes = [...l.x.matchAll(/\bLIVE(\d+)\b/g)].map((m) => m[0]);
      if (codes.length) {
        if (f.code) { if (codes.includes(PLAN.code)) pct = PLAN.pct; }
        else pct = +codes[0].slice(4);
      }
      const mentions = [];
      w.forEach((x, i) => { for (const [kw, p] of Object.entries(PRODUCTS)) if (x === kw.toLowerCase() || (f.da && p.da.includes(x))) mentions.push([i, kw]); });
      const brk = /\b(break|comments|giveaway|welcome|thanks for watching)\b/i.test(l.x) || (f.da && /\b(pause|konkurrencen|velkommen)\b/i.test(l.x));
      const vague = /\bthis one\b/i.test(l.x) || (f.da && /\bden (her|der)\b/i.test(l.x));
      let target = cur ? cur.kw : null, colour = cur ? cur.colour : null, why = "kept";
      if (f.deix && vague && l.cue.r) { target = l.cue.r[0]; colour = l.cue.r[1]; why = "reach"; }
      else if (f.held && l.cue.h) { target = l.cue.h[0]; colour = l.cue.h[1]; why = "held"; }
      else if (mentions.length) { target = mentions[mentions.length - 1][1]; why = "mention"; }
      if (!f.held || !l.cue.h || why === "mention") {
        const cw = w.map((x) => COLOUR_WORDS[x] || (f.da && COLOUR_DA[x])).filter(Boolean);
        const okc = target ? cw.filter((c) => PRODUCTS[target].colours.includes(c)) : [];
        if (okc.length) colour = okc[okc.length - 1];
      }
      if (target && (!colour || !PRODUCTS[target].colours.includes(colour))) colour = PRODUCTS[target].colours[0];
      if (f.brk && brk && !mentions.length && why !== "held" && why !== "reach") target = null;
      if (f.confirm && target && (!cur || target !== cur.kw)) {
        if (pending === target) pending = null;
        else { pending = target; target = cur ? cur.kw : null; colour = cur ? cur.colour : null; }
      } else pending = null;
      let card = null;
      if (target) {
        const size = (l.x.match(/\b(?:in|i|[A-Z]{4,}) (S|M|L)\b/) || [])[1];
        const so = f.stock && size && PLAN.stock.some((e) => e.t <= l.s && e.kw === target && e.colour === colour && e.size === size);
        card = { kw: target, colour, price: r2(PRODUCTS[target].price * (1 - pct / 100)), note: so ? `${size} sold out` : "" };
      }
      tl.push({ t: l.s + lat, card, line: l.id });
      cur = card;
    }
    return tl;
  }

  // ---------- Scorer ----------
  const ON_TIME = 10, LATE = 40;
  const cardAt = (tl, t) => { let c = null; for (const e of tl) if (e.t <= t) c = e.card; return c; };
  const same = (c, g) => (!c && !g) || (c && g && c.kw === g[0] && c.colour === g[1] && Math.abs(c.price - g[2]) < 0.006 && (c.note || "") === (g[3] || ""));
  const show = (c) => (c ? `${PRODUCTS[c.kw] ? PRODUCTS[c.kw].name : c.kw}, ${c.colour}, ${c.price.toFixed(2)}${c.note ? ", " + c.note : ""}` : "no card");
  const showG = (g) => (g ? show({ kw: g[0], colour: g[1], price: g[2], note: g[3] || "" }) : "no card");
  function score(tl) {
    const per = L.map((l) => {
      const now = cardAt(tl, l.s + ON_TIME); let v;
      if (same(now, l.gold)) v = "ok";
      else if (!l.gold) v = "extra";
      else { let late = false; for (const e of tl) if (e.t > l.s + ON_TIME && e.t <= l.s + LATE && same(e.card, l.gold)) late = true; v = late ? "late" : "wrong"; }
      return { l, now, v };
    });
    const n = (v) => per.filter((p) => p.v === v).length;
    return { per, ok: n("ok"), late: n("late"), wrong: n("wrong"), extra: n("extra"), byTrap: TRAPS.map((_, t) => { const r = per.filter((p) => p.l.trap === t); return { n: r.length, ok: r.filter((p) => p.v === "ok").length }; }) };
  }

  // ---------- UI ----------
  let mode = "Tagger v3", feats = { ...PRESETS[mode] }, pasted = null, cur = null;
  const VERD = { ok: ["good", "correct"], late: ["warn", "late"], wrong: ["bad", "wrong card"], extra: ["bad", "card when none"] };
  const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="note small">${note}</div></div>`;
  function timeline(tl, s) {
    const W = 900, T = 990, x = (t) => 70 + (t / T) * (W - 80);
    const band = (y, segs) => segs.map(([a, b, c]) => c ? `<rect x="${x(a).toFixed(1)}" y="${y}" width="${Math.max(1, x(b) - x(a)).toFixed(1)}" height="22" rx="3" fill="${PRODUCTS[c.kw] ? PRODUCTS[c.kw].col : "#999"}" opacity="0.85"><title>${esc(show(c))}</title></rect>` : "").join("");
    const segs = (pts) => pts.map((p, i) => [p.t, i + 1 < pts.length ? pts[i + 1].t : T, p.card]);
    const goldPts = L.map((l) => ({ t: l.s, card: l.gold ? { kw: l.gold[0], colour: l.gold[1], price: l.gold[2], note: l.gold[3] || "" } : null }));
    let svg = `<svg viewBox="0 0 ${W} 120" width="100%" role="img" aria-label="Hand-marked cards and tagger cards over the show">`;
    svg += `<text x="0" y="31" font-size="12" fill="#666">Hand-marked</text><text x="0" y="65" font-size="12" fill="#666">Tagger</text>`;
    svg += band(16, segs(goldPts)) + band(50, segs(tl));
    s.per.forEach((p) => { const c = p.v === "ok" ? "#2e8b57" : p.v === "late" ? "#c98a1a" : "#c0392b"; svg += `<circle cx="${x(p.l.s).toFixed(1)}" cy="88" r="4.5" fill="${c}"><title>${p.l.id} ${p.l.t}: ${VERD[p.v][1]}</title></circle>`; });
    for (let m = 0; m <= 16; m += 2) svg += `<text x="${x(m * 60).toFixed(1)}" y="112" font-size="11" fill="#888" text-anchor="middle">${m}:00</text>`;
    svg += "</svg>";
    return svg + `<div class="row small" style="gap:14px">${Object.values(PRODUCTS).map((p) => `<span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${p.col};vertical-align:middle"></span> ${esc(p.name)}</span>`).join("")}<span class="note">Dots: green correct, amber late, red wrong or shown when none.</span></div>`;
  }
  function drawTabs() {
    $("spr-tabs").innerHTML = Object.keys(PRESETS).concat(["My switches"], pasted ? ["Pasted timeline"] : []).map((n) => `<button data-n="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    $("spr-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (PRESETS[mode]) feats = { ...PRESETS[mode] }; run(); }));
    $("spr-feats").innerHTML = FEATURES.map(([k, l]) => `<label class="small" style="display:flex;gap:6px;align-items:center;margin:2px 0"><input type="checkbox" data-k="${k}" ${feats[k] ? "checked" : ""} ${mode === "Pasted timeline" ? "disabled" : ""}> ${esc(l)}</label>`).join("");
    $("spr-feats").querySelectorAll("input").forEach((i) => (i.onchange = () => { feats[i.dataset.k] = i.checked ? 1 : 0; mode = "My switches"; run(); }));
    $("spr-note").textContent = NOTES[mode] || (mode === "Pasted timeline" ? "Your pasted card timeline, scored against the same hand-marked moments." : "Your own combination of tagger features.");
  }
  const toRows = (tl) => tl.filter((e) => e.t > 0).map((e) => [mmss(e.t), e.card ? e.card.kw : null, e.card ? e.card.colour : null, e.card ? e.card.price : null, e.card ? e.card.note : ""]);
  function run() {
    drawTabs();
    const tl = mode === "Pasted timeline" ? pasted : tag(feats);
    const s = score(tl); cur = { tl, s };
    $("spr-stats").innerHTML = stat("Correct cards", `${s.ok}<small>/${L.length}</small>`, `Right product, variant, price and note on screen ${ON_TIME} s after the line, or no card when none is due.`) +
      stat("Late cards", s.late, `The right card arrived, but between ${ON_TIME} and ${LATE} s after the line.`) +
      stat("Wrong cards", `<span style="color:${s.wrong ? "var(--bad)" : "inherit"}">${s.wrong}</span>`, "Wrong product, variant, price or stock note, or no card when one is due.") +
      stat("Cards when none", `<span style="color:${s.extra ? "var(--bad)" : "inherit"}">${s.extra}</span>`, "A product on screen during a greeting, a break or a giveaway.");
    $("spr-tl").innerHTML = timeline(tl, s);
    const all = Object.entries(PRESETS).map(([n, f]) => [n, score(tag(f))]);
    if (!PRESETS[mode]) all.push([mode, s]);
    $("spr-traps").innerHTML = `<table><tr><th>Planted trap</th>${all.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>` +
      TRAPS.map((t, i) => `<tr><td>${t}</td>${all.map(([, r]) => { const b = r.byTrap[i], p = b.ok / b.n; return `<td><div class="mono small">${b.ok}/${b.n}</div><div class="bar"><span style="width:${(100 * p).toFixed(0)}%;background:${p === 1 ? "var(--good)" : p >= 0.5 ? "var(--warn)" : "var(--bad)"}"></span></div></td>`; }).join("")}</tr>`).join("") +
      `<tr><td><b>All moments</b></td>${all.map(([, r]) => `<td class="mono small"><b>${r.ok} correct</b><br>${r.late} late · ${r.wrong} wrong · ${r.extra} extra</td>`).join("")}</tr></table>`;
    $("spr-moments").innerHTML = `<table><tr><th>Time</th><th>Host says</th><th>Camera</th><th>Should show</th><th>On screen +${ON_TIME} s</th></tr>${s.per.map((p) => `<tr><td class="mono small">${p.l.t}<div class="note">${p.l.id}</div></td><td class="small"><span class="pill info">${p.l.lang}</span> ${esc(p.l.x)}${p.l.why ? `<div class="note">${esc(p.l.why)}</div>` : ""}</td><td class="small">${p.l.cue.h ? `holds ${esc(PRODUCTS[p.l.cue.h[0]].name)} (${p.l.cue.h[1]})` : ""}${p.l.cue.r ? `<br>reaches for ${esc(PRODUCTS[p.l.cue.r[0]].name)}` : ""}</td><td class="small">${esc(showG(p.l.gold))}<div class="note">${TRAPS[p.l.trap]}</div></td><td class="small"><span class="pill ${VERD[p.v][0]}">${VERD[p.v][1]}</span> ${esc(show(p.now))}</td></tr>`).join("")}</table>`;
    $("spr-ta").value = "[\n" + toRows(tl).map((r) => JSON.stringify(r)).join(",\n") + "\n]";
  }
  function drawPlan() {
    $("spr-plan").innerHTML = `<div class="tablewrap"><table><tr><th>Comment keyword</th><th>Product</th><th>Colours</th><th>Price (DKK)</th></tr>${Object.entries(PRODUCTS).map(([k, p]) => `<tr><td class="mono">${k}</td><td>${esc(p.name)}</td><td>${p.colours.join(", ")}</td><td class="mono">${p.price}</td></tr>`).join("")}</table></div>
      <p class="small">Show code: <b class="mono">${PLAN.code}</b>, ${PLAN.pct} percent off everything once it is read out. Stock events: ${PLAN.stock.map((e) => `${mmss(e.t)} ${esc(e.text)}`).join("; ")}.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("spr-tabs")) return;
    $("spr-go").onclick = () => {
      try {
        const rows = JSON.parse($("spr-ta").value); if (!Array.isArray(rows)) throw new Error("expected a list of [time, keyword, colour, price, note] rows");
        const tl = [{ t: 0, card: null }].concat(rows.map((r) => ({ t: secs(r[0]), card: r[1] ? { kw: String(r[1]).toUpperCase(), colour: String(r[2] || "").toLowerCase(), price: +r[3], note: r[4] || "" } : null }))).sort((a, b) => a.t - b.t);
        if (tl.some((e) => isNaN(e.t))) throw new Error("every row needs a time like \"1:24\"");
        pasted = tl; mode = "Pasted timeline"; $("spr-msg").textContent = ""; run();
      } catch (e) { $("spr-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    drawPlan(); run();
  });
})();
