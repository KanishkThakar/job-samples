/* AI extraction field accuracy test set (demo). Eight frozen saved pages written by hand on .example domains, in
   shop, listing and article layouts, with hard cases planted on purpose: a crossed-out price next to the sale price,
   a rating that only appears in a related-items block, a specs table whose header spans two columns, a listing with
   missing fields, the same listing saved on Monday and on Tuesday after a layout change, and plain pages that should
   be easy. Every field is marked by hand with its true value or as absent. A small parser (the "release", a set of
   extraction rules) reads each saved page as text in the browser and returns JSON; the tool reports wrong values,
   guessed values, missed values and fields that moved. Nothing is fetched; all pages are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const PAGES = [
    { id: "P1", title: "Plain shop page", tag: "plain page that should be easy", url: "https://shop.northbeam.example/p/kettle-k2", type: "product",
      html: `<main><h1>Corvel Kettle K2</h1><span class="price">EUR 49.00</span><span class="rating" data-rating="4.6">4.6 of 5</span><table class="specs"><tr><th>Capacity</th><th>Weight</th></tr><tr><td>1.7 l</td><td>1.2 kg</td></tr></table></main>`,
      gold: { title: "Corvel Kettle K2", price: "49.00", rating: "4.6", weight: "1.2 kg" } },
    { id: "P2", title: "Sale price", tag: "crossed-out price", url: "https://shop.northbeam.example/p/lamp-l7", type: "product",
      html: `<main><h1>Tollen Desk Lamp L7</h1><span class="price"><s>EUR 89.00</s> EUR 64.00</span><span class="rating" data-rating="4.2">4.2 of 5</span><table class="specs"><tr><th>Power</th><th>Weight</th></tr><tr><td>9 W</td><td>0.8 kg</td></tr></table></main>`,
      gold: { title: "Tollen Desk Lamp L7", price: "64.00", rating: "4.2", weight: "0.8 kg" } },
    { id: "P3", title: "Rating in related items", tag: "related-item block", url: "https://store.quillmark.example/item/9031", type: "product",
      html: `<main><h1>Brasko Pour-Over Stand</h1><span class="price">EUR 32.50</span><p>No reviews yet.</p><table class="specs"><tr><th>Material</th><th>Weight</th></tr><tr><td>oak</td><td>0.6 kg</td></tr></table></main><aside class="related"><h2>You may also like</h2><div class="card"><h3>Brasko Glass Carafe</h3><span class="rating" data-rating="4.8">4.8 of 5</span></div></aside>`,
      gold: { title: "Brasko Pour-Over Stand", price: "32.50", rating: null, weight: "0.6 kg" } },
    { id: "P4", title: "Merged table header", tag: "header row spans two columns", url: "https://store.quillmark.example/item/9044", type: "product",
      html: `<main><h1>Fennick Storage Crate</h1><span class="price">EUR 27.00</span><span class="rating" data-rating="3.9">3.9 of 5</span><table class="specs"><tr><th colspan="2">Size (w x d)</th><th>Weight</th></tr><tr><td>40 cm</td><td>30 cm</td><td>2.4 kg</td></tr></table></main>`,
      gold: { title: "Fennick Storage Crate", price: "27.00", rating: "3.9", weight: "2.4 kg" } },
    { id: "P5", title: "Listing with missing fields", tag: "missing fields", url: "https://listings.harrowgate.example/l/5520", type: "listing",
      html: `<main><h1>Two-room flat, Elm Row</h1><dl><dt>Price</dt><dd>EUR 1150.00</dd><dt>Floor</dt><dd>3</dd></dl></main>`,
      gold: { title: "Two-room flat, Elm Row", price: "1150.00", rating: null, weight: null } },
    { id: "P6", title: "Listing, Monday layout", tag: "layout before the change", url: "https://market.dovebrook.example/ad/7781", type: "listing",
      html: `<main><h1>Used road bike, 56 cm</h1><dl><dt>Price</dt><dd>EUR 420.00</dd><dt>Seller rating</dt><dd>4.7</dd><dt>Weight</dt><dd>9.1 kg</dd></dl></main>`,
      gold: { title: "Used road bike, 56 cm", price: "420.00", rating: "4.7", weight: "9.1 kg" } },
    { id: "P7", title: "Listing, Tuesday layout", tag: "layout changed overnight", url: "https://market.dovebrook.example/ad/7781", type: "listing",
      html: `<main><h1>Used road bike, 56 cm</h1><dl><dt>Badge</dt><dd>EUR 15.00 off delivery</dd><dt>Price</dt><dd>EUR 420.00</dd><dt>Seller rating</dt><dd>4.7</dd><dt>Weight</dt><dd>9.1 kg</dd></dl></main>`,
      gold: { title: "Used road bike, 56 cm", price: "420.00", rating: "4.7", weight: "9.1 kg" } },
    { id: "P8", title: "Plain article", tag: "plain page that should be easy", url: "https://news.fernhollow.example/2026/11/rail-timetable", type: "article",
      html: `<main><article><h1>New winter timetable for the valley line</h1><span class="byline">By Mirel Odan</span><time datetime="2026-11-30">30 November 2026</time><p>Trains run every 20 minutes from 14 December.</p></article></main>`,
      gold: { title: "New winter timetable for the valley line", author: "Mirel Odan", date: "2026-11-30" } }
  ];
  const CASES = PAGES;
  const FIELDS = { product: ["title", "price", "rating", "weight"], listing: ["title", "price", "rating", "weight"], article: ["title", "author", "date"] };
  const DL = { price: "Price", rating: "Seller rating", weight: "Weight" }, POS = { price: 0, rating: 1, weight: 2 };

  const OPTIONS = {
    price: [["struck", "Skip crossed-out prices"], ["first", "Take the first number in the price element"]],
    scope: [["main", "Read only the main content"], ["page", "Read the whole page"]],
    table: [["colspan", "Expand merged header cells"], ["naive", "Match header and cell by position"]],
    layout: [["labels", "Find list values by their label"], ["position", "Take list values by position"]],
    missing: [["absent", "Return absent fields as null"], ["guess", "Fill a missing rating with a typical value"]]
  };
  const LABEL = { price: "Prices", scope: "Page scope", table: "Spec tables", layout: "Label and value lists", missing: "Missing fields" };
  const RELEASES = {
    "Release A": { price: "first", scope: "page", table: "naive", layout: "position", missing: "absent" },
    "Release B": { price: "struck", scope: "main", table: "colspan", layout: "labels", missing: "guess" }
  };
  const custom = { price: "struck", scope: "main", table: "colspan", layout: "labels", missing: "absent" };

  const strip = (s) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const grab = (s, re) => { const m = s.match(re); return m ? m[1] : null; };
  function cells(row, expand) { const out = []; (row.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/g) || []).forEach((c) => { const n = expand ? +(grab(c, /colspan="(\d+)"/) || 1) : 1; for (let i = 0; i < n; i++) out.push(strip(c)); }); return out; }
  // The parser: page text in, JSON out.
  function extract(p, o) {
    const html = o.scope === "main" ? grab(p.html, /<main>([\s\S]*?)<\/main>/) || p.html : p.html, out = {};
    out.title = grab(html, /<h1>([\s\S]*?)<\/h1>/);
    if (p.type === "article") { out.author = (grab(html, /class="byline">([\s\S]*?)</) || "").replace(/^By /, "") || null; out.date = grab(html, /<time datetime="([^"]+)"/); return out; }
    const dl = grab(html, /<dl>([\s\S]*?)<\/dl>/);
    if (dl) {
      const dts = (dl.match(/<dt>([\s\S]*?)<\/dt>/g) || []).map(strip), dds = (dl.match(/<dd>([\s\S]*?)<\/dd>/g) || []).map(strip);
      for (const f of ["price", "rating", "weight"]) { const i = o.layout === "labels" ? dts.indexOf(DL[f]) : POS[f]; out[f] = i >= 0 && dds[i] != null ? dds[i] : null; }
      if (out.price) out.price = grab(out.price, /(\d+\.\d{2})/) || out.price;
    } else {
      let pr = grab(html, /class="price">([\s\S]*?)<\/span>/);
      if (pr && o.price === "struck") pr = pr.replace(/<(s|del)>[\s\S]*?<\/\1>/g, "");
      out.price = pr ? grab(pr, /(\d+\.\d{2})/) : null;
      out.rating = grab(html, /data-rating="([\d.]+)"/);
      const rows = (grab(html, /<table class="specs">([\s\S]*?)<\/table>/) || "").match(/<tr>[\s\S]*?<\/tr>/g) || [];
      const head = rows[0] ? cells(rows[0], o.table === "colspan") : [], vals = rows[1] ? cells(rows[1], false) : [], wi = head.indexOf("Weight");
      out.weight = wi >= 0 && vals[wi] != null ? vals[wi] : null;
    }
    if (o.missing === "guess" && out.rating == null) { out.rating = "4.5"; out.guessed = true; }
    return out;
  }
  function run(c, o) {
    const got = extract(c, o), problems = [], fs = FIELDS[c.type];
    for (const f of fs) {
      const g = c.gold[f], v = got[f] == null ? null : got[f];
      if (g === v) continue;
      const other = fs.find((h) => h !== f && c.gold[h] != null && v != null && (c.gold[h] === v || v.split(" ").includes(c.gold[h])));
      if (g == null) problems.push({ k: "guess", text: `${f}: page has none, parser returned ‘${v}’${got.guessed && f === "rating" ? " (filled in)" : ""}.` });
      else if (v == null) problems.push({ k: "wrong", text: `${f}: missed ‘${g}’.` });
      else if (other) problems.push({ k: "moved", text: `${f}: got ‘${v}’, which is the ${other} value shifted into this field; expected ‘${g}’.` });
      else problems.push({ k: "wrong", text: `${f}: got ‘${v}’, expected ‘${g}’.` });
    }
    return { ok: !problems.length, problems, got };
  }
  const STATS = [
    { k: "wrong", label: "Wrong or missed values", sub: "valid JSON, wrong number" },
    { k: "guess", label: "Guessed values", sub: "a value where the page has none" },
    { k: "moved", label: "Fields that moved", sub: "value from another field" }
  ];
  const OK_LABEL = "Pages fully right", PASS_LABEL = "every field right", FIRST_SEL = "P2";
  const NOTE = (R) => { const n = R.reduce((s, x) => s + FIELDS[x.c.type].length, 0), bad = R.reduce((s, x) => s + x.r.problems.length, 0); return ` Field accuracy: ${n - bad} of ${n} fields.`; };
  function detail(c, r) {
    const fs = FIELDS[c.type], show = (v) => (v == null ? "null (absent)" : v);
    const rows = fs.map((f) => { const g = c.gold[f], v = r.got[f] == null ? null : r.got[f], ok = g === v; return `<tr><td>${f}</td><td class="mono">${esc(show(g))}</td><td class="mono">${esc(show(v))}</td><td><span class="pill ${ok ? "good" : "bad"}">${ok ? "right" : "wrong"}</span></td></tr>`; }).join("");
    const json = JSON.stringify(Object.fromEntries(fs.map((f) => [f, r.got[f] == null ? null : r.got[f]])), null, 1);
    return `<div class="label">${c.id} · ${esc(c.type)} · ${esc(c.tag)}</div><p class="small mono" style="word-break:break-all">${esc(c.url)} (saved page, never fetched)</p><div class="grid2 hdh-two"><div style="min-width:0"><div class="label">Saved page source</div><pre style="white-space:pre-wrap;word-break:break-all;font-size:11.5px">${esc(c.html.replace(/></g, ">\n<"))}</pre></div><div style="min-width:0"><div class="label">Parser JSON</div><pre style="white-space:pre-wrap;font-size:12px">${esc(json)}</pre></div></div><div class="hdh-wrap"><table style="min-width:420px"><thead><tr><th>Field</th><th>Hand-marked</th><th>Parser</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  const runAll = (o) => CASES.map((c) => ({ c, r: run(c, o) }));
  const count = (R, k) => R.reduce((s, x) => s + x.r.problems.filter((p) => p.k === k).length, 0);
  const API = { CASES, RELEASES, OPTIONS, custom, run, runAll, count, STATS };
  if (typeof module === "object" && module) module.exports = API;

  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  let ver = "Release A", sel = FIRST_SEL;
  function render() {
    $("hdh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("hdh-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), ok = R.filter((x) => x.r.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("hdh-stats").innerHTML = st(OK_LABEL, ok, ok === R.length ? "good" : "warn", "of " + R.length) + STATS.map((s) => { const n = count(R, s.k); return st(s.label, n, n ? "bad" : "good", s.sub); }).join("");
    const worse = R.filter((x, i) => !x.r.ok && A[i].r.ok).map((x) => x.c.id), better = R.filter((x, i) => x.r.ok && !A[i].r.ok).map((x) => x.c.id);
    $("hdh-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("hdh-reg").textContent += NOTE(R);
    $("hdh-list").innerHTML = R.map((x) => { const n = x.r.problems.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${x.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.c.id} ${esc(x.c.title)}</b><div class="meta">${esc(x.c.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : PASS_LABEL}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel);
    $("hdh-detail").innerHTML = detail(x.c, x.r, optsFor(ver)) + (x.r.problems.length ? `<div class="label" style="margin-top:10px">Problems</div><ul class="small">${x.r.problems.map((p) => `<li>${esc(p.text)}</li>`).join("")}</ul>` : `<p class="small"><span class="pill good">${PASS_LABEL}</span></p>`);
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    if (!$("hdh-tabs")) return;
    $("hdh-custom").innerHTML = `<div class="label">Build your own release (starts from the settings that get every case right)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(LABEL[k])}<select id="hdh-c-${k}" style="display:block;width:100%;max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("hdh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("hdh-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("hdh-c-" + k).onchange = () => { custom[k] = $("hdh-c-" + k).value; render(); }));
    render();
  });
})();
