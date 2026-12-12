/* Fashion search test set (demo). A seeded catalogue of invented products, twelve queries with misspellings, colours,
   materials and Swedish terms, graded relevance computed from product attributes, and a scorer that grades any
   ranking on NDCG@5 and on brand rules: no sold-out item in the top five, the asked-for colour first, and a
   merchandiser's pin honoured. Two synthetic rankers are included and can be tried on any query. Products, ids and
   popularity are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const CATS = { shirt: ["linen", "cotton"], dress: ["linen", "cotton", "silk"], trousers: ["linen", "cotton", "wool", "denim"], jacket: ["denim", "leather", "wool"], coat: ["wool"], sweater: ["wool", "cotton"], sneakers: ["leather", "canvas"] };
  const COLOURS = ["black", "white", "off-white", "navy", "beige", "red", "green"];
  const FITS = ["Relaxed", "Slim", "Classic", "Oversized", "Cropped", "Straight"];
  function catalogue() {
    const r = rng(54), P = [], seen = {};
    const add = (fit, colour, material, cat, stock, pop) => { const id = "9P-" + String(P.length + 1).padStart(3, "0"); P.push({ id, title: `${fit} ${colour} ${material} ${cat}`, colour, material, cat, stock, pop }); };
    // planted traps first
    add("Relaxed", "black", "linen", "shirt", 14, 0.42);
    add("Oversized", "black", "linen", "shirt", 0, 0.91);    // sold out and popular
    add("Classic", "white", "linen", "shirt", 22, 0.96);     // popular, wrong colour
    add("Slim", "beige", "linen", "shirt", 9, 0.18);         // the merchandiser's pick for "linen shirt"
    add("Classic", "off-white", "leather", "sneakers", 30, 0.88); // near-white, very popular
    add("Classic", "white", "leather", "sneakers", 11, 0.35);
    add("Straight", "red", "silk", "dress", 0, 0.8);         // sold out
    add("Straight", "navy", "cotton", "trousers", 12, 0.31);
    while (P.length < 60) {
      const cats = Object.keys(CATS), cat = cats[Math.floor(r() * cats.length)], mats = CATS[cat], material = mats[Math.floor(r() * mats.length)];
      const colour = COLOURS[Math.floor(r() * COLOURS.length)], key = colour + material + cat;
      if ((seen[key] = (seen[key] || 0) + 1) > 2) continue;
      add(FITS[Math.floor(r() * FITS.length)], colour, material, cat, r() < 0.18 ? 0 : 1 + Math.floor(r() * 40), +(0.05 + 0.9 * r()).toFixed(2));
    }
    return P;
  }
  const PRODUCTS = catalogue();
  const BYID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
  const Q = (id, q, intent, kind, pin) => ({ id, q, intent, kind, pin });
  const QUERIES = [
    Q("Q1", "black linen shirt", { colour: "black", material: "linen", cat: "shirt" }, "plain"),
    Q("Q2", "blak linnen shirt", { colour: "black", material: "linen", cat: "shirt" }, "misspelling"),
    Q("Q3", "svart linneskjorta", { colour: "black", material: "linen", cat: "shirt" }, "Swedish"),
    Q("Q4", "white sneakers", { colour: "white", cat: "sneakers" }, "colour"),
    Q("Q5", "vita sneakers", { colour: "white", cat: "sneakers" }, "Swedish"),
    Q("Q6", "wool coat", { material: "wool", cat: "coat" }, "material"),
    Q("Q7", "ullkappa", { material: "wool", cat: "coat" }, "Swedish"),
    Q("Q8", "navy trousers", { colour: "navy", cat: "trousers" }, "colour"),
    Q("Q9", "denim jacket", { material: "denim", cat: "jacket" }, "material"),
    Q("Q10", "linen shirt", { material: "linen", cat: "shirt" }, "pinned", "9P-004"),
    Q("Q11", "röd klänning", { colour: "red", cat: "dress" }, "Swedish"),
    Q("Q12", "lether jaket", { material: "leather", cat: "jacket" }, "misspelling"),
  ];
  // Gold: graded relevance from attributes. Wrong category = 0; then +1 for each asked attribute that matches.
  const grade = (p, it) => (p.cat !== it.cat ? 0 : 1 + (it.colour ? +(p.colour === it.colour) : 1) + (it.material ? +(p.material === it.material) : 1));
  const ideal = (q) => PRODUCTS.filter((p) => p.stock > 0).map((p) => ({ p, g: grade(p, q.intent) })).filter((x) => x.g > 0).sort((a, b) => b.g - a.g || b.p.pop - a.p.pop);

  // ---- two synthetic rankers ----
  const tok = (s) => s.toLowerCase().split(/[^a-zåäöé-]+/).flatMap((w) => w.split("-")).filter(Boolean);
  function rankV1(query) { // exact title tokens + popularity; no spelling tolerance, no Swedish, ignores stock and pins
    const qt = tok(query);
    return PRODUCTS.map((p) => { const tt = new Set(tok(p.title)); const m = qt.filter((w) => tt.has(w)).length; return { p, s: m ? m + 0.5 * p.pop : 0 }; }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.p.id);
  }
  const SV = { svart: ["colour", "black"], vit: ["colour", "white"], vita: ["colour", "white"], vitt: ["colour", "white"], röd: ["colour", "red"], röda: ["colour", "red"], rött: ["colour", "red"], marinblå: ["colour", "navy"], grön: ["colour", "green"], beige: ["colour", "beige"],
    linne: ["material", "linen"], bomull: ["material", "cotton"], ull: ["material", "wool"], läder: ["material", "leather"],
    skjorta: ["cat", "shirt"], klänning: ["cat", "dress"], byxor: ["cat", "trousers"], jacka: ["cat", "jacket"], kappa: ["cat", "coat"], rock: ["cat", "coat"], tröja: ["cat", "sweater"] };
  const EN = {}; COLOURS.forEach((c) => (EN[c] = ["colour", c])); ["linen", "cotton", "wool", "leather", "denim", "silk", "canvas"].forEach((m) => (EN[m] = ["material", m])); Object.keys(CATS).forEach((c) => (EN[c] = ["cat", c])); Object.assign(EN, { trouser: ["cat", "trousers"], sneaker: ["cat", "sneakers"], jeans: ["material", "denim"] });
  const VOCAB = { ...EN, ...SV };
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  function parse(query) { // vocabulary, then Swedish compounds (longest part first), then one-edit spelling fixes
    const out = {}; const words = Object.keys(VOCAB).sort((a, b) => b.length - a.length);
    for (const w of tok(query)) {
      if (VOCAB[w]) { out[VOCAB[w][0]] = VOCAB[w][1]; continue; }
      let rest = w, hit = false;
      const svAt = (x) => words.find((v) => x.startsWith(v) && Object.prototype.hasOwnProperty.call(SV, v));
      while (rest) { const part = svAt(rest); if (!part) break; out[SV[part][0]] = SV[part][1]; rest = rest.slice(part.length); if (!svAt(rest) && rest[0] === "s" && svAt(rest.slice(1))) rest = rest.slice(1); hit = true; } // joint "s" as in bomullsskjorta
      if (hit) continue;
      const near = words.filter((v) => w.length >= 4 && lev(w, v) <= (w.length >= 6 ? 2 : 1)).sort((a, b) => lev(w, a) - lev(w, b))[0];
      if (near) out[VOCAB[near][0]] = VOCAB[near][1];
    }
    return out;
  }
  const PINS = { "linen shirt": "9P-004" };
  function rankV2(query) { // attributes + spelling + Swedish, hides sold-out, honours pins; colour weighted too low
    const it = parse(query); const W = { cat: 2, material: 1, colour: 0.3 };
    const ranked = PRODUCTS.filter((p) => p.stock > 0).map((p) => ({ p, s: Object.entries(it).reduce((s, [k, v]) => s + (p[k] === v ? W[k] : 0), 0) })).filter((x) => x.s >= 2 || (!it.cat && x.s > 0)).map((x) => ({ ...x, s: x.s + 1.5 * x.p.pop })).sort((a, b) => b.s - a.s).map((x) => x.p.id);
    const pin = PINS[query.trim().toLowerCase()]; return pin ? [pin, ...ranked.filter((id) => id !== pin)] : ranked;
  }
  const RELEASES = { "Keyword search v1 (synthetic)": Object.fromEntries(QUERIES.map((q) => [q.id, rankV1(q.q).slice(0, 10)])), "Search v2 (synthetic)": Object.fromEntries(QUERIES.map((q) => [q.id, rankV2(q.q).slice(0, 10)])) };

  // ---- scorer ----
  function ndcg(q, ids, k) {
    const gain = (id) => { const p = BYID[id]; return p && p.stock > 0 ? Math.pow(2, grade(p, q.intent)) - 1 : 0; };
    const dcg = ids.slice(0, k).reduce((s, id, i) => s + gain(id) / Math.log2(i + 2), 0);
    const idcg = ideal(q).slice(0, k).reduce((s, x, i) => s + (Math.pow(2, x.g) - 1) / Math.log2(i + 2), 0);
    return idcg ? dcg / idcg : 0;
  }
  function scoreQ(q, ids) {
    ids = (Array.isArray(ids) ? ids : []).map(String); const top = ids.slice(0, 5).map((id) => BYID[id]).filter(Boolean);
    const oos = top.filter((p) => p.stock === 0).map((p) => p.id);
    const first = BYID[ids[0]];
    const exists = PRODUCTS.some((p) => p.stock > 0 && p.cat === q.intent.cat && p.colour === q.intent.colour);
    const wrongColour = !!(q.intent.colour && exists && first && first.colour !== q.intent.colour);
    const pinMiss = !!(q.pin && ids[0] !== q.pin);
    const unknown = ids.filter((id) => !BYID[id]);
    return { n: ndcg(q, ids, 5), oos, wrongColour, pinMiss, empty: !ids.length, unknown, first };
  }
  function score(out) {
    const rows = QUERIES.map((q) => ({ q, ids: out[q.id] || [], s: scoreQ(q, out[q.id]) }));
    const mean = rows.reduce((a, r) => a + r.s.n, 0) / rows.length;
    const kinds = {}; rows.forEach((r) => { (kinds[r.q.kind] = kinds[r.q.kind] || []).push(r.s.n); });
    return { rows, mean, oos: rows.filter((r) => r.s.oos.length).length, colour: rows.filter((r) => r.s.wrongColour).length, colourN: QUERIES.filter((q) => q.intent.colour).length, pin: rows.filter((r) => r.s.pinMiss).length, empty: rows.filter((r) => r.s.empty).length, kinds };
  }
  const chip = (id, q) => { const p = BYID[id]; if (!p) return `<span class="pill bad mono">${esc(id)}?</span>`; const g = grade(p, q.intent); return `<span class="pill ${p.stock === 0 ? "bad" : g === 3 ? "good" : g === 2 ? "info" : "warn"}" title="${esc(p.title)}">${esc(p.id)} ${esc(p.colour)} ${esc(p.material)} ${esc(p.cat)}${p.stock === 0 ? " · sold out" : ""}</span>`; };
  function render(out, base) {
    const s = score(out), b = base ? score(base) : null; const f2 = (x) => x.toFixed(2);
    document.getElementById("dp-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Mean NDCG@5</div><div class="stat">${f2(s.mean)}</div><div class="note">${b ? `First release: ${f2(b.mean)}` : "1.00 = the ideal in-stock order"}</div><div class="note small">${Object.entries(s.kinds).map(([k, v]) => `${esc(k)} ${f2(v.reduce((a, x) => a + x, 0) / v.length)}`).join(" · ")}</div></div>
      <div class="card"><div class="label">Brand rule breaks</div><div class="stat" style="color:${s.oos + s.colour + s.pin ? "var(--bad)" : "var(--good)"}">${s.oos + s.colour + s.pin}</div><div class="note">${s.oos} queries show a sold-out item in the top 5 · ${s.colour} of ${s.colourN} colour queries put another colour first · pin ${s.pin ? "ignored" : "honoured"}</div></div>
      <div class="card"><div class="label">Queries with no results</div><div class="stat" style="color:${s.empty ? "var(--bad)" : "var(--good)"}">${s.empty}</div><div class="note">A misspelling or a Swedish word should still find the shirt.</div></div></div>`;
    document.getElementById("dp-rows").innerHTML = `<div class="tablewrap"><table><tr><th>Query</th><th>NDCG@5</th><th>Top 5 from this release</th></tr>${s.rows.map((r, i) => `<tr><td class="small"><b>${esc(r.q.q)}</b><div class="note">${esc(r.q.kind)} · wants ${esc(Object.values(r.q.intent).join(" "))}${r.q.pin ? ` · pinned ${r.q.pin}` : ""}</div></td>
      <td style="min-width:110px"><span class="mono">${f2(r.s.n)}</span>${b ? ` <span class="note mono">(was ${f2(b.rows[i].s.n)})</span>` : ""}<div class="bar"><span style="width:${Math.round(100 * r.s.n)}%;background:${r.s.n > 0.9 ? "var(--good)" : r.s.n > 0.6 ? "var(--accent)" : "var(--warn)"}"></span></div></td>
      <td class="small">${r.ids.length ? r.ids.slice(0, 5).map((id) => chip(id, r.q)).join(" ") : '<span class="pill bad">no results</span>'}${r.s.oos.length ? '<div><span class="pill bad">rule</span> sold-out item in the top 5</div>' : ""}${r.s.wrongColour ? `<div><span class="pill bad">rule</span> first result is ${esc(r.s.first.colour)}, query asks for ${esc(r.q.intent.colour)}</div>` : ""}${r.s.pinMiss ? `<div><span class="pill bad">rule</span> merchandiser pinned ${r.q.pin} to first place</div>` : ""}${r.s.unknown.length ? `<div class="note">unknown ids: ${esc(r.s.unknown.join(", "))}</div>` : ""}</td></tr>`).join("")}</table></div>
      <div class="note small" style="margin-top:6px">Colours: <span class="pill good">all asked attributes</span> <span class="pill info">right type, one attribute off</span> <span class="pill warn">right type only</span> <span class="pill bad">sold out</span>. Relevance grades come from product attributes, so the gold order is computed, not typed.</div>`;
  }
  function tryQuery() {
    const q = document.getElementById("dp-q").value; const it = parse(q);
    const fake = { intent: { cat: it.cat || "", colour: it.colour, material: it.material } };
    const col = (name, ids) => `<div class="card"><div class="label">${esc(name)}</div>${ids.length ? ids.slice(0, 5).map((id, i) => `<div class="small" style="margin:3px 0">${i + 1}. ${chip(id, fake)} <span class="note">${esc(BYID[id].title)}, pop ${BYID[id].pop}</span></div>`).join("") : '<span class="pill bad">no results</span>'}</div>`;
    document.getElementById("dp-try").innerHTML = `<div class="note small" style="margin:6px 0">v2 reads this as: ${Object.keys(it).length ? Object.entries(it).map(([k, v]) => `${esc(k)}=${esc(v)}`).join(", ") : "nothing it knows"}</div><div class="grid2">${col("Keyword search v1", rankV1(q))}${col("Search v2", rankV2(q))}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dp-cat").innerHTML = `<div class="tablewrap" style="max-height:300px"><table><tr><th>Id</th><th>Title</th><th>Stock</th><th>Popularity</th></tr>${PRODUCTS.map((p) => `<tr><td class="mono small">${p.id}</td><td class="small">${esc(p.title)}</td><td class="small">${p.stock ? p.stock : '<span class="pill bad">sold out</span>'}</td><td class="mono small">${p.pop}</td></tr>`).join("")}</table></div>`;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const tabs = document.getElementById("dp-tabs"), ta = document.getElementById("dp-json"), msg = document.getElementById("dp-msg");
    const drawTabs = () => { tabs.innerHTML = names.concat(["__own"]).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join(""); };
    const run = () => { let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } render(out, cur === names[0] ? null : RELEASES[names[0]]); };
    tabs.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; cur = t.dataset.n; ta.value = cur === "__own" ? JSON.stringify(Object.fromEntries(QUERIES.map((q) => [q.id, []])), null, 1) : JSON.stringify(RELEASES[cur]); drawTabs(); run(); };
    document.getElementById("dp-go").onclick = run;
    document.getElementById("dp-q").oninput = tryQuery;
    ta.value = JSON.stringify(RELEASES[cur]); drawTabs(); run(); tryQuery();
  });
})();
