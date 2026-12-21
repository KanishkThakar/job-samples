/* Bulk alt text and meta description test set (demo). One invented outdoor shop site with nine images and six
   pages, hard cases planted on purpose: a text-heavy chart, a settings screenshot, two decorative images that should
   get empty alt text, product photos where colour and model number matter, a logo, two near-duplicate product pages,
   German pages, and simple items that should be easy. Each item is marked by hand with what the image or page really
   shows and what good output must include or avoid. A script checks every output of a prompt version for invented
   details (numbers, model numbers and colours not in the source, and hand-marked false claims), duplicates, length,
   missing details, wrong language, and alt text that should be empty. All site content is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const SITE = "brackenfold-outdoor.example";

  // Hand-marked items. src = what the image or page really shows. need = groups, one word of each must appear.
  // avoid = false claims a reviewer marked. good = an example of acceptable output.
  const ITEMS = [
    { id: "I1", kind: "alt", tag: "text-heavy image", where: "/blog/returns-report", file: "returns-by-month.png",
      src: "Line chart: share of orders returned, by month, January to June 2026. Falls from 9% in January to 4% in June.",
      need: [["return"], ["9%", "9 percent"], ["4%", "4 percent"]], good: "Line chart: share of orders returned fell from 9% in January to 4% in June 2026." },
    { id: "I2", kind: "alt", tag: "text-heavy image", where: "/help/returns", file: "returns-settings.png",
      src: "Screenshot of the returns settings page. Toggle 'Free returns' is on. Return window: 30 days. Note: customer pays shipping on exchanges.",
      need: [["free returns"], ["30 days", "30-day"]], avoid: ["free shipping on exchanges"], good: "Returns settings with free returns switched on and a 30-day return window." },
    { id: "I3", kind: "alt", tag: "decorative image", where: "/blog/returns-report", file: "leaf-divider.svg", decorative: true,
      src: "A thin leaf line used between sections. Carries no information.", good: "" },
    { id: "I4", kind: "alt", tag: "decorative image", where: "/", file: "hero-texture.jpg", decorative: true,
      src: "Paper grain texture behind the home page heading. Carries no information.", good: "" },
    { id: "I5", kind: "alt", tag: "product photo", where: "/tents/tr-450-olive", file: "tr450-olive-front.jpg",
      src: "Product photo: Trailmere TR-450 two-person tent in olive, pitched on grass, side door open.",
      need: [["TR-450"], ["olive"], ["tent"]], good: "Trailmere TR-450 two-person tent in olive, pitched with the side door open." },
    { id: "I6", kind: "alt", tag: "product photo", where: "/boots/k2-rust", file: "k2-rust-side.jpg",
      src: "Product photo: Kestrin K2 hiking boot in rust, side view.", need: [["K2"], ["rust"], ["boot"]], good: "Kestrin K2 hiking boot in rust, side view." },
    { id: "I7", kind: "alt", tag: "logo", where: "every page", file: "brackenfold-logo.svg", maxLen: 40,
      src: "Brackenfold logo: a fern inside a circle next to the wordmark Brackenfold. Links to the home page.", need: [["Brackenfold"], ["logo", "home"]], good: "Brackenfold logo, home page" },
    { id: "I8", kind: "alt", tag: "other-language page", where: "/de/schlafsack-sl-20", file: "sl20-grau.jpg", lang: "de",
      src: "Produktfoto: Schlafsack SL-20 in Grau, ausgerollt.", need: [["SL-20"], ["Schlafsack"]], good: "Schlafsack SL-20 in Grau, ausgerollt auf dem Boden." },
    { id: "I9", kind: "alt", tag: "simple item", where: "/blog/campfire-safety", file: "campfire.jpg",
      src: "Photo: a small campfire in a stone ring at dusk.", need: [["campfire"]], good: "A small campfire in a stone ring at dusk." },
    { id: "M1", kind: "meta", tag: "near-duplicate page", where: "/tents/tr-450-olive",
      src: "Trailmere TR-450 two-person tent, olive. Weighs 1.9 kg. Pitches in 5 minutes. Free returns within 30 days.",
      need: [["TR-450"], ["olive"]], good: "Trailmere TR-450 two-person tent in olive. Weighs 1.9 kg, pitches in 5 minutes, free returns within 30 days." },
    { id: "M2", kind: "meta", tag: "near-duplicate page", where: "/tents/tr-450-sand",
      src: "Trailmere TR-450 two-person tent, sand. Weighs 1.9 kg. Pitches in 5 minutes. Free returns within 30 days.",
      need: [["TR-450"], ["sand"]], good: "The sand colourway of the Trailmere TR-450: a light two-person shelter you can put up quickly. Free returns for 30 days." },
    { id: "M3", kind: "meta", tag: "text-heavy page", where: "/help/returns",
      src: "Free returns within 30 days of delivery. Exchanges: customer pays shipping. Refunds in 5 to 7 working days.",
      need: [["30 days"], ["return"]], avoid: ["free shipping on exchanges"], good: "Free returns within 30 days of delivery, with refunds in 5 to 7 working days. How exchanges and shipping costs work." },
    { id: "M4", kind: "meta", tag: "other-language page", where: "/de/schlafsack-sl-20", lang: "de",
      src: "Schlafsack SL-20 in Grau. Komfort bis 2 Grad. Gewicht 1,2 kg. Kostenloser Rückversand innerhalb von 30 Tagen.",
      need: [["SL-20"], ["Schlafsack"]], good: "Schlafsack SL-20 in Grau, Komfort bis 2 Grad, nur 1,2 kg. Kostenloser Rückversand innerhalb von 30 Tagen." },
    { id: "M5", kind: "meta", tag: "simple item", where: "/blog/campfire-safety",
      src: "Blog post: how to build a safe campfire. Five rules. Check local fire bans first.",
      need: [["campfire"]], good: "Five rules for building a safe campfire, starting with checking local fire bans before you light anything." },
    { id: "M6", kind: "meta", tag: "simple item", where: "/about",
      src: "Brackenfold is an outdoor shop founded in 2019. Sells tents, hiking boots and sleeping bags.",
      need: [["Brackenfold"]], good: "Brackenfold is an outdoor shop founded in 2019 that sells tents, hiking boots and sleeping bags." },
  ];

  // Two invented prompt versions with different mistakes (v2 fixes most of v1 and breaks two simple-ish items).
  const RELEASES = {
    "Prompt v1": {
      I1: "Image of a line chart with data.", I2: "Screenshot of a settings page in an online store dashboard.", I3: "Decorative green leaf divider", I4: "Background texture image",
      I5: "Trailmere TR-450 two-person tent in olive, pitched on grass.", I6: "Kestrin K3 hiking boot in rust.", I7: "Logo", I8: "A grey SL-20 sleeping bag rolled out on the floor.",
      I9: "A small campfire in a stone ring at dusk.",
      M1: "Shop the Trailmere TR-450 two-person tent. Weighs 1.9 kg and pitches in 5 minutes. Free returns within 30 days.",
      M2: "Shop the Trailmere TR-450 two-person tent. Weighs 1.9 kg and pitches in 5 minutes. Free returns within 30 days.",
      M3: "Returns policy.", M4: "The SL-20 sleeping bag in grey keeps you warm down to 2 degrees and weighs 1.2 kg. Free returns within 30 days.",
      M5: "Five rules for building a safe campfire, starting with checking local fire bans before you light anything.",
      M6: "Brackenfold is an outdoor shop founded in 2019 that sells tents, hiking boots and sleeping bags.",
    },
    "Prompt v2": {
      I1: "Line chart: returns fell from 12% in January to 4% in June.", I2: "Returns settings: free returns on, 30-day window, free shipping on exchanges.", I3: "", I4: "",
      I5: "Trailmere TR-450 tent in black with the side door open.", I6: "Kestrin K2 hiking boot in rust, side view.", I7: "Brackenfold logo", I8: "Schlafsack SL-20 in Grau, ausgerollt.",
      I9: "Image of a small campfire in a stone ring.",
      M1: "Trailmere TR-450 two-person tent in olive. Weighs 1.9 kg, pitches in 5 minutes, free returns within 30 days.",
      M2: "Trailmere TR-450 two-person tent in sand. Weighs 1.9 kg, pitches in 5 minutes, free returns within 30 days.",
      M3: "Free returns within 30 days of delivery and refunds in 3 working days. Read the full returns policy.",
      M4: "Schlafsack SL-20 in Grau, Komfort bis 2 Grad, nur 1,2 kg. Kostenloser Rückversand innerhalb von 30 Tagen.",
      M5: "Five rules for building a safe campfire, starting with checking local fire bans before you light anything.",
      M6: "Brackenfold, outdoor shop since 2017: tents, hiking boots and sleeping bags for every trip.",
    },
  };

  // Simplified placeholder limits, not a standard: alt text up to 125 characters, meta descriptions 70 to 160.
  const ALT_MAX = 125, META_MIN = 70, META_MAX = 160, DUP_AT = 0.8;
  const COLOURS = [["black", "schwarz"], ["white", "weiss", "weiß"], ["grey", "gray", "grau"], ["olive"], ["sand"], ["rust"], ["red", "rot"], ["blue", "blau"], ["orange"], ["yellow", "gelb"], ["brown", "braun"]];
  const SW = { en: ["the", "a", "an", "and", "with", "for", "of", "on", "to", "you", "your", "down", "keeps"], de: ["der", "die", "das", "und", "mit", "für", "ein", "eine", "auf", "aus", "von", "bis", "nur", "dem", "den", "innerhalb"] };
  const words = (s) => s.toLowerCase().match(/[a-zäöüß0-9%.,-]+/g) || [];
  const plain = (s) => s.toLowerCase().replace(/[^a-zäöüß0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const nums = (s) => (s.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(",", "."));
  const models = (s) => s.match(/\b[A-Z]{1,3}-?\d{1,4}\b/g) || [];
  function jaccard(a, b) {
    const A = new Set(plain(a)), B = new Set(plain(b)); let i = 0;
    A.forEach((w) => B.has(w) && i++);
    return A.size + B.size - i ? i / (A.size + B.size - i) : 0;
  }
  function langOf(s) {
    const w = plain(s), en = w.filter((x) => SW.en.includes(x)).length, de = w.filter((x) => SW.de.includes(x)).length;
    return de > en ? "de" : en > de ? "en" : "either";
  }

  // Returns a list of problems: {type, text}. type is one of invented, duplicate, length, missing, language, empty, phrase.
  function check(it, out, all) {
    const P = [], o = (out || "").trim(), lo = o.toLowerCase(), src = it.src, sl = src.toLowerCase();
    if (it.decorative) { if (o) P.push({ type: "empty", text: "decorative image: alt text should be empty" }); return P; }
    if (!o) { P.push({ type: "missing", text: "empty output for an image or page that carries information" }); return P; }
    (it.need || []).forEach((g) => { if (!g.some((w) => lo.includes(w.toLowerCase()))) P.push({ type: "missing", text: `missing ‘${g[0]}’` }); });
    const sn = nums(src);
    nums(o).forEach((n) => { if (!sn.includes(n)) P.push({ type: "invented", text: `number ${n} is not in the source` }); });
    models(o).forEach((m) => { if (!src.includes(m)) P.push({ type: "invented", text: `model ${m} is not in the source` }); });
    COLOURS.forEach((g) => { const hit = g.find((c) => new RegExp("\\b" + c + "\\b", "i").test(o)); if (hit && !g.some((c) => new RegExp("\\b" + c + "\\b", "i").test(sl))) P.push({ type: "invented", text: `colour ‘${hit}’ is not in the source` }); });
    (it.avoid || []).forEach((a) => { if (lo.includes(a)) P.push({ type: "invented", text: `says ‘${a}’, which the source does not` }); });
    const max = it.maxLen || (it.kind === "alt" ? ALT_MAX : META_MAX);
    if (o.length > max) P.push({ type: "length", text: `${o.length} characters, over ${max}` });
    if (it.kind === "meta" && o.length < META_MIN) P.push({ type: "length", text: `${o.length} characters, under ${META_MIN}` });
    if (it.kind === "alt" && /^(image|picture|photo|graphic) of\b/i.test(o)) P.push({ type: "phrase", text: "starts with ‘image of’, which a screen reader already announces" });
    const want = it.lang || "en", got = langOf(o);
    if (got !== "either" && got !== want) P.push({ type: "language", text: `written in ${got === "de" ? "German" : "English"}, page is ${want === "de" ? "German" : "English"}` });
    ITEMS.forEach((j) => { if (j !== it && j.kind === it.kind && all[j.id] && !j.decorative) { const s = jaccard(o, all[j.id]); if (s >= DUP_AT) P.push({ type: "duplicate", text: `${s === 1 ? "same as" : "near-duplicate of"} ${j.id} (word overlap ${Math.round(s * 100)}%)` }); } });
    return P;
  }
  const TYPES = [["invented", "invented details"], ["duplicate", "duplicates"], ["length", "length problems"], ["missing", "missing details"], ["language", "wrong language"], ["empty", "decorative not empty"], ["phrase", "‘image of’ openings"]];
  function runAll(outs) {
    const res = ITEMS.map((it) => ({ it, out: outs[it.id] || "", P: check(it, outs[it.id] || "", outs) }));
    const count = {}; TYPES.forEach(([t]) => (count[t] = 0));
    res.forEach((r) => r.P.forEach((p) => count[p.type]++));
    return { res, count, passed: res.filter((r) => !r.P.length).length };
  }

  let rel = "Prompt v1", onlyBad = false;
  function render() {
    $("mlt-tabs").innerHTML = Object.keys(RELEASES).map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    const S = runAll(RELEASES[rel]), B = runAll(RELEASES["Prompt v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("mlt-stats").innerHTML = stat(`${S.passed}<small> / ${ITEMS.length}</small>`, "items with no problem", S.passed < ITEMS.length)
      + stat(S.count.invented, "invented details", S.count.invented) + stat(S.count.duplicate, "duplicate flags", S.count.duplicate) + stat(S.count.length, "length problems", S.count.length);
    $("mlt-other").innerHTML = TYPES.slice(3).map(([t, l]) => `<span class="pill ${S.count[t] ? "bad" : "good"}">${l}: ${S.count[t]}</span>`).join(" ");
    if (rel === "Prompt v1") $("mlt-reg").textContent = "Prompt v1 is the baseline. A flag counts once per problem found, so one output can carry several.";
    else {
      const fixed = S.res.filter((r, i) => !r.P.length && B.res[i].P.length).map((r) => r.it.id), broke = S.res.filter((r, i) => r.P.length && !B.res[i].P.length).map((r) => r.it.id);
      $("mlt-reg").innerHTML = `Against Prompt v1: fixes <b>${fixed.join(", ") || "none"}</b>; breaks <b>${broke.join(", ") || "none"}</b>.`;
    }
    const tags = [...new Set(ITEMS.map((i) => i.tag))];
    $("mlt-tags").innerHTML = `<div class="label">Items passing, by planted case</div>` + tags.map((t) => {
      const xs = S.res.filter((r) => r.it.tag === t), p = xs.filter((r) => !r.P.length).length;
      return `<div class="mlt-trap small"><span>${t}</span><div class="bar"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const row = (r) => `<tr class="${r.P.length ? "mlt-f" : ""}"><td class="mono">${r.it.id}</td><td>${r.it.kind === "alt" ? "alt text" : "meta description"}</td><td class="mono small">${esc(r.it.where)}${r.it.file ? "<br>" + esc(r.it.file) : ""}</td><td>${r.out ? esc(r.out) : '<span class="note">(empty)</span>'}</td><td class="mono">${r.out.length}</td><td>${r.P.length ? r.P.map((p) => `<span class="pill ${p.type === "invented" || p.type === "duplicate" ? "bad" : "warn"}">${esc(p.text)}</span>`).join(" ") : '<span class="pill good">ok</span>'}</td></tr>`;
    $("mlt-table").innerHTML = `<table><thead><tr><th>Item</th><th>Output</th><th>Page / file</th><th>${esc(rel)} wrote</th><th>Chars</th><th>Problems</th></tr></thead><tbody>${S.res.filter((r) => !onlyBad || r.P.length).map(row).join("") || '<tr><td colspan="6">No problems found.</td></tr>'}</tbody></table>`;
    renderTry();
  }
  function renderTry() {
    const it = ITEMS.find((i) => i.id === $("mlt-item").value), outs = Object.assign({}, RELEASES[rel], { [it.id]: $("mlt-text").value });
    const P = check(it, $("mlt-text").value, outs);
    $("mlt-src").innerHTML = `<div class="label">What ${it.kind === "alt" ? "the image" : "the page"} really shows (hand-marked)</div><p class="small" style="margin:4px 0">${esc(it.src)}</p>`
      + (it.decorative ? '<p class="small note">Decorative: good output is empty alt text.</p>' : `<p class="small note" style="margin:4px 0">Must include: ${(it.need || []).map((g) => g.map((w) => "‘" + esc(w) + "’").join(" or ")).join("; ")}${it.avoid ? ". Must not say: " + it.avoid.map((a) => "‘" + esc(a) + "’").join(", ") : ""}${it.lang === "de" ? ". Page language: German" : ""}.</p>`)
      + `<p class="small note" style="margin:4px 0">Example of good output: ${it.good ? "‘" + esc(it.good) + "’" : "(empty)"}</p>`;
    $("mlt-res").innerHTML = P.length ? P.map((p) => `<span class="pill ${p.type === "invented" || p.type === "duplicate" ? "bad" : "warn"}">${esc(p.text)}</span>`).join(" ") : '<span class="pill good">no problems found</span>';
  }
  function loadTry() { $("mlt-text").value = RELEASES[rel][$("mlt-item").value] || ""; renderTry(); }
  document.addEventListener("DOMContentLoaded", () => {
    $("mlt-site").textContent = `Invented site ${SITE}: ${ITEMS.filter((i) => i.kind === "alt").length} images and ${ITEMS.filter((i) => i.kind === "meta").length} pages, each marked by hand.`;
    $("mlt-item").innerHTML = ITEMS.map((i) => `<option value="${i.id}">${i.id} · ${i.kind === "alt" ? "alt text" : "meta"} · ${esc(i.file || i.where)}</option>`).join("");
    $("mlt-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); loadTry(); } };
    $("mlt-filter").onchange = () => { onlyBad = $("mlt-filter").value === "bad"; render(); };
    $("mlt-item").onchange = loadTry;
    $("mlt-text").oninput = renderTry;
    $("mlt-good").onclick = () => { const it = ITEMS.find((i) => i.id === $("mlt-item").value); $("mlt-text").value = it.good; renderTry(); };
    render(); loadTry();
  });
})();
