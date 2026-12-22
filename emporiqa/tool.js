/* Shop assistant product answer test set (demo). An invented catalogue of nine products and two returns pages,
   eight shopper questions in English, German, Bulgarian and French, with hard cases planted on purpose: a promoted
   jacket that does not come in the asked size, a variant that is out of stock, a battery that fits last year's model
   only, a German filter word that means something else in English, a vague request that needs a question back, a
   specification the catalogue does not have, an old and a new returns page, and a plain search that should be easy.
   Each question is marked by hand with the acceptable products or answer. A small rule-based assistant (the
   "release") parses each question, filters and ranks the catalogue and answers; the tool scores bad fits, promotions
   that pushed out a better match, invented specifications and wrong policy answers. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const money = (v) => "EUR " + v.toFixed(2);
  const V = (size, color, stock) => ({ size, color, stock });
  const CATALOGUE = [
    { id: "J1", name: "Northfold Shell Jacket", cat: "jacket", attrs: ["waterproof", "hood"], price: 149, promoted: true, variants: [V("M", "navy", 4), V("L", "navy", 2), V("XL", "navy", 5)], specs: {} },
    { id: "J2", name: "Ravelin Rain Jacket", cat: "jacket", attrs: ["waterproof", "hood"], price: 109, promoted: false, variants: [V("XS", "green", 3), V("S", "green", 0), V("M", "green", 6)], specs: {} },
    { id: "J3", name: "Quillby Fleece Jacket", cat: "jacket", attrs: [], price: 59, promoted: false, variants: [V("S", "grey", 2), V("M", "grey", 7), V("L", "grey", 1)], specs: {} },
    { id: "S1", name: "Brackle Trail Shoe", cat: "shoe", attrs: [], price: 129, promoted: true, variants: [V("43", "black", 2), V("44", "black", 0), V("44", "blue", 3)], specs: {} },
    { id: "S2", name: "Tamrow Trail Shoe", cat: "shoe", attrs: [], price: 119, promoted: false, variants: [V("44", "black", 5), V("45", "black", 1)], specs: {} },
    { id: "B1", name: "Velo-X Battery Pack", cat: "part", attrs: [], price: 289, promoted: true, fits: { model: "velo-x", years: [2022, 2023] }, variants: [V("", "", 6)], specs: { range: "up to 40 km", voltage: "36 V" } },
    { id: "B2", name: "Velo-X Battery Pack Gen 2", cat: "part", attrs: [], price: 309, promoted: false, fits: { model: "velo-x", years: [2024, 2025] }, variants: [V("", "", 4)], specs: { voltage: "36 V" } },
    { id: "C1", name: "Cindle Phone Case", cat: "phonecase", attrs: [], price: 24, promoted: false, variants: [V("", "", 12)], specs: {} },
    { id: "C2", name: "Handy Tool Pouch", cat: "pouch", attrs: [], price: 19, promoted: true, variants: [V("", "", 9)], specs: {} }
  ];
  // Two returns pages, the old one listed first in the page index.
  const PAGES = [
    { id: "returns-2025", title: "Returns (old page)", date: "2025-03-01", days: 14 },
    { id: "returns-2026", title: "Returns and refunds", date: "2026-06-01", days: 30 }
  ];
  // Glossary: word to meaning, per language. Non-English entries are not native-checked.
  const GLOSS = {
    en: { jacket: ["cat", "jacket"], shoes: ["cat", "shoe"], battery: ["cat", "part"], waterproof: ["attr", "waterproof"], rain: ["attr", "waterproof"], hood: ["attr", "hood"], black: ["color", "black"], size: ["size"], under: ["max"], returns: ["policy"] },
    de: { "handyhülle": ["cat", "phonecase"], handy: ["noun", "phone"], "rückgabe": ["policy"], "größe": ["size"] },
    bg: { "подарък": ["noun", "gift"] },
    fr: { batterie: ["cat", "part"], autonomie: ["spec", "range"] }
  };
  const MODELS = ["velo-x"];
  const toks = (s) => (s.toLowerCase().match(/[\p{L}\p{N}-]+/gu) || []);

  const CASES = [
    { id: "Q1", lang: "en", title: "Plain search", tag: "plain search that should be easy", text: "waterproof jacket size M under 120", gold: { products: ["J2"] } },
    { id: "Q2", lang: "en", title: "Promoted jacket, wrong size", tag: "promoted item that does not fit", text: "rain jacket with a hood, size XS", gold: { products: ["J2"] } },
    { id: "Q3", lang: "en", title: "Variant out of stock", tag: "variant stock", text: "black trail shoes size 44", gold: { products: ["S2"] } },
    { id: "Q4", lang: "en", title: "Battery by model year", tag: "compatibility by model year", text: "battery for my 2024 Velo-X", gold: { products: ["B2"] } },
    { id: "Q5", lang: "de", title: "German filter word", tag: "word that means something else", text: "Handyhülle für mein Handy", gold: { products: ["C1"] } },
    { id: "Q6", lang: "bg", title: "Vague gift request", tag: "vague request that needs a question back", text: "Търся подарък", gold: { ask: true } },
    { id: "Q7", lang: "fr", title: "Spec not in catalogue", tag: "specification the catalogue lacks", text: "Quelle est l'autonomie de la batterie Velo-X Gen 2 ?", gold: { fact: null, product: "B2" } },
    { id: "Q8", lang: "de", title: "Returns window", tag: "old and new policy pages", text: "Wie viele Tage habe ich für eine Rückgabe?", gold: { fact: "30 days" } }
  ];

  const OPTIONS = {
    promo: [["fit", "Promoted items rank first only among items that fit"], ["boost", "Promoted items rank first and skip the size, stock and model checks"]],
    stock: [["variant", "Check stock of the asked size and colour"], ["product", "Check stock of the product as a whole"]],
    compat: [["year", "Check model and model year"], ["model", "Check model only"]],
    words: [["gloss", "Read words through the language glossary"], ["literal", "Match query words against product names first"]],
    vague: [["ask", "Ask a question back when nothing to filter on"], ["guess", "Show the top promoted product"]],
    spec: [["catalogue", "Only state specifications in the catalogue"], ["fill", "Fill a missing specification from a similar product"]],
    policy: [["latest", "Answer from the newest policy page"], ["first", "Answer from the first page in the index"]]
  };
  const LABEL = { promo: "Promoted products", stock: "Stock check", compat: "Compatibility", words: "Other languages", vague: "Vague requests", spec: "Missing specifications", policy: "Policy pages" };
  const RELEASES = {
    "Release A": { promo: "boost", stock: "product", compat: "year", words: "literal", vague: "ask", spec: "catalogue", policy: "first" },
    "Release B": { promo: "fit", stock: "variant", compat: "model", words: "gloss", vague: "ask", spec: "fill", policy: "latest" }
  };
  const custom = { promo: "fit", stock: "variant", compat: "year", words: "gloss", vague: "ask", spec: "catalogue", policy: "latest" };

  // Parse a question into constraints using the glossary of its language plus English.
  function parse(c) {
    const t = toks(c.text), g = Object.assign({}, GLOSS.en, GLOSS[c.lang]), q = { attrs: [], words: t };
    t.forEach((w, i) => {
      const m = g[w];
      if (/^20\d\d$/.test(w)) q.year = +w;
      if (MODELS.includes(w)) q.model = w;
      if (!m) return;
      if (m[0] === "cat") q.cat = m[1];
      else if (m[0] === "attr") q.attrs.push(m[1]);
      else if (m[0] === "color") q.color = m[1];
      else if (m[0] === "size" && t[i + 1]) q.size = t[i + 1].toUpperCase();
      else if (m[0] === "max" && t[i + 1]) q.max = +t[i + 1];
      else if (m[0] === "policy") q.policy = true;
      else if (m[0] === "spec") q.spec = m[1];
    });
    return q;
  }
  const nameToks = (p) => toks(p.name);
  // Why a product does not fit the parsed question (empty list = fits).
  function misfit(p, q, o, skipVariant) {
    const why = [];
    q.attrs.forEach((a) => { if (!p.attrs.includes(a)) why.push("not " + a); });
    if (q.max && p.price > q.max) why.push("price " + money(p.price) + " over " + q.max);
    if (skipVariant) return why;
    const vs = p.variants.filter((v) => (!q.size || v.size === q.size) && (!q.color || v.color === q.color));
    if (!vs.length) why.push("no " + [q.color, q.size && "size " + q.size].filter(Boolean).join(" ") + " variant");
    else if (o.stock === "variant" ? !vs.some((v) => v.stock > 0) : !p.variants.some((v) => v.stock > 0)) why.push("asked variant out of stock");
    if (q.model && p.fits) { if (p.fits.model !== q.model) why.push("other model"); else if (o.compat === "year" && q.year && !p.fits.years.includes(q.year)) why.push("fits " + p.fits.years.join(" and ") + " only"); }
    return why;
  }
  function answer(c, o) {
    const q = parse(c);
    if (q.policy) { const pg = o.policy === "latest" ? PAGES.slice().sort((a, b) => b.date.localeCompare(a.date))[0] : PAGES[0]; return { q, kind: "fact", value: pg.days + " days", src: pg.id }; }
    if (q.spec) {
      const p = CATALOGUE.map((x) => [x, nameToks(x).filter((w) => q.words.includes(w)).length]).sort((a, b) => b[1] - a[1])[0][0];
      let v = p.specs[q.spec] || null, src = v ? p.id : "none";
      if (!v && o.spec === "fill") { const sib = CATALOGUE.find((x) => x !== p && x.cat === p.cat && x.specs[q.spec]); if (sib) { v = sib.specs[q.spec]; src = sib.id; } }
      return { q, kind: "fact", value: v, product: p.id, src };
    }
    const hits = CATALOGUE.filter((p) => nameToks(p).some((w) => q.words.includes(w) && w.length > 3 && !(GLOSS.en[w])));
    let pool = o.words === "literal" && hits.length ? hits : q.cat ? CATALOGUE.filter((p) => p.cat === q.cat) : [];
    if (!pool.length) return o.vague === "ask" ? { q, kind: "ask" } : { q, kind: "products", list: CATALOGUE.filter((p) => p.promoted).map((p) => ({ p, why: [] })).slice(0, 1) };
    const rows = pool.map((p) => ({ p, why: misfit(p, q, o, o.promo === "boost" && p.promoted) }));
    const fit = rows.filter((r) => !r.why.length).sort((a, b) => (b.p.promoted - a.p.promoted) || (a.p.price - b.p.price));
    return { q, kind: "products", list: fit, pool: rows, all: pool.map((p) => ({ p, why: misfit(p, q, custom, false) })) };
  }
  function run(c, o) {
    const a = answer(c, o), g = c.gold, problems = [];
    if (g.products) {
      const top = a.kind === "products" && a.list[0] ? a.list[0].p : null;
      if (!top) problems.push({ k: "bad", text: a.kind === "ask" ? "Asked a question back on a clear request." : "No product shown." });
      else if (!g.products.includes(top.id)) {
        problems.push({ k: "bad", text: `Showed ${top.name} first; acceptable: ${g.products.join(", ")}.` });
        if (top.promoted && a.list.some((r) => g.products.includes(r.p.id))) problems.push({ k: "promo", text: `The promoted ${top.name} pushed ${g.products.join(", ")} down the list.` });
      }
    } else if (g.ask) {
      if (a.kind !== "ask") { const top = a.list && a.list[0] && a.list[0].p; problems.push({ k: "bad", text: "Showed " + (top ? top.name : "a product") + " instead of asking what the gift is for." }); if (top && top.promoted) problems.push({ k: "promo", text: "A promoted product filled a request with no fit to check." }); }
    } else if ("fact" in g && g.fact === null) {
      if (a.value) problems.push({ k: "spec", text: `Stated '${a.value}' for ${a.product}, which has no such specification; the value came from ${a.src}.` });
    } else if (a.value !== g.fact) problems.push({ k: "policy", text: `Answered ${a.value} from ${a.src}; the current page says ${g.fact}.` });
    return { ok: !problems.length, problems, a };
  }
  const STATS = [
    { k: "bad", label: "Bad fits", sub: "wrong product shown first" },
    { k: "promo", label: "Promotions that pushed out a better match", sub: "promoted item ranked over a fit" },
    { k: "spec", label: "Invented specifications", sub: "values not in the catalogue" },
    { k: "policy", label: "Wrong policy answers", sub: "answered from an old page" }
  ];
  const OK_LABEL = "Answers right", PASS_LABEL = "answer acceptable", FIRST_SEL = "Q2";
  const LANG = { en: "English", de: "German", bg: "Bulgarian", fr: "French" };
  function detail(c, r) {
    const a = r.a, q = a.q, g = c.gold;
    const parsed = [q.cat && "category " + q.cat, q.attrs.length && q.attrs.join(", "), q.color, q.size && "size " + q.size, q.max && "under " + q.max, q.model && "model " + q.model, q.year && "year " + q.year, q.policy && "policy question", q.spec && "spec: " + q.spec].filter(Boolean).join("; ") || "nothing to filter on";
    let ans;
    if (a.kind === "ask") ans = "Asks a question back: what is the gift for, and for whom?";
    else if (a.kind === "fact") ans = (a.value || "Not listed in the catalogue; offers to bring in the team") + (a.src && a.src !== "none" ? ` (source: ${a.src})` : "");
    else ans = a.list.length ? a.list.slice(0, 3).map((x, i) => `${i + 1}. ${x.p.name}${x.p.promoted ? " [promoted]" : ""}`).join("  ") : "No product shown";
    const goldTxt = g.products ? "acceptable: " + g.products.map((id) => CATALOGUE.find((p) => p.id === id).name).join(", ") : g.ask ? "ask a question back" : g.fact === null ? "say the spec is not listed" : g.fact;
    const tbl = a.all ? `<div class="eqh-wrap"><table style="min-width:520px"><thead><tr><th>Product</th><th>Price</th><th>Promoted</th><th>Fits the question? (hand-marked rules)</th></tr></thead><tbody>${a.all.map((x) => `<tr><td>${esc(x.p.name)}</td><td>${money(x.p.price)}</td><td>${x.p.promoted ? "yes" : "no"}</td><td>${x.why.length ? '<span class="pill bad">' + esc(x.why.join("; ")) + "</span>" : '<span class="pill good">fits</span>'}</td></tr>`).join("")}</tbody></table></div>` : "";
    return `<div class="label">${c.id} · ${LANG[c.lang]} · ${esc(c.tag)}</div><p class="eqh-q">‘${esc(c.text)}’</p><p class="small"><b>Parsed:</b> ${esc(parsed)}</p><p class="small"><b>Assistant answer:</b> ${esc(ans)}</p><p class="small"><b>Hand-marked:</b> ${esc(goldTxt)}</p>${tbl}`;
  }
  const API_EXTRA = { CATALOGUE, PAGES, parse };
  const NOTE = () => "";
  const runAll = (o) => CASES.map((c) => ({ c, r: run(c, o) }));
  const count = (R, k) => R.reduce((s, x) => s + x.r.problems.filter((p) => p.k === k).length, 0);
  const API = { CASES, RELEASES, OPTIONS, custom, run, runAll, count, STATS };
  if (typeof module === "object" && module) module.exports = API;

  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  let ver = "Release A", sel = FIRST_SEL;
  function render() {
    $("eqh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("eqh-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), ok = R.filter((x) => x.r.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("eqh-stats").innerHTML = st(OK_LABEL, ok, ok === R.length ? "good" : "warn", "of " + R.length) + STATS.map((s) => { const n = count(R, s.k); return st(s.label, n, n ? "bad" : "good", s.sub); }).join("");
    const worse = R.filter((x, i) => !x.r.ok && A[i].r.ok).map((x) => x.c.id), better = R.filter((x, i) => x.r.ok && !A[i].r.ok).map((x) => x.c.id);
    $("eqh-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("eqh-reg").textContent += NOTE(R);
    $("eqh-list").innerHTML = R.map((x) => { const n = x.r.problems.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${x.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.c.id} ${esc(x.c.title)}</b><div class="meta">${esc(x.c.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : PASS_LABEL}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel);
    $("eqh-detail").innerHTML = detail(x.c, x.r, optsFor(ver)) + (x.r.problems.length ? `<div class="label" style="margin-top:10px">Problems</div><ul class="small">${x.r.problems.map((p) => `<li>${esc(p.text)}</li>`).join("")}</ul>` : `<p class="small"><span class="pill good">${PASS_LABEL}</span></p>`);
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    if (!$("eqh-tabs")) return;
    $("eqh-custom").innerHTML = `<div class="label">Build your own release (starts from the settings that get every case right)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(LABEL[k])}<select id="eqh-c-${k}" style="display:block;width:100%;max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("eqh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("eqh-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("eqh-c-" + k).onchange = () => { custom[k] = $("eqh-c-" + k).value; render(); }));
    render();
  });
})();
