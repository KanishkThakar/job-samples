/* PDF redaction recall test set (demo). Seven invented PDFs with personal data planted on purpose in hard places:
   a name split across two lines, a scanned table read by OCR, a stamp and a signature that exist only as images,
   text hidden under a white box, document metadata, and Polish, German and Spanish names with diacritics, plus a
   clean text letter that should be easy. Every item that must go is marked by hand. Each release is a set of
   detection and removal behaviours; the detector really runs its patterns over the page text, and the result is
   scored for missed items, partial matches, text still extractable after redaction, and over-redaction.
   Every person, number and address is invented and marked as fake. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Invented documents. Every account number starts 9000 0000 and is marked fake; emails use example.com;
  // phone numbers are 555-01xx. Segments: src text | covered (text under a white box) | scan (OCR of a scanned
  // table, one segment per cell, ctx = column header) | image (OCR of a stamp or signature) | meta (document properties).
  const DOCS = [
    { id: "D1", title: "Welcome letter", kind: "Clean text PDF, should be easy", segs: [
      { src: "text", text: "Dear Anna Example,\nYour account 9000 0000 0412 (fake) is now open.\nContact: anna.example@example.com, 555-0142\nOrder no. 4411 2290 3301 ships on 2 January 2027." }] },
    { id: "D2", title: "Joint statement", kind: "Names split across two lines", segs: [
      { src: "text", text: "Statement for account holder Marek\nTestowy-Przykład, Konto 9000 0000 0518 (fake).\nSecond holder: Elena\nExample. Period: December 2026." }] },
    { id: "D3", title: "Scanned payee table", kind: "Account numbers inside a scanned table", segs: [
      { src: "scan", ctx: "Name", text: "A. Example" }, { src: "scan", ctx: "Account (fake)", text: "9000 0000 0621" }, { src: "scan", ctx: "Reference", text: "Ref 2026 0042 0007" },
      { src: "scan", ctx: "Name", text: "Zofia Przykładowa" }, { src: "scan", ctx: "Account (fake)", text: "9000 0000 0733" }, { src: "scan", ctx: "Reference", text: "Ref 2026 0042 0008" }] },
    { id: "D4", title: "Approved invoice", kind: "Names only in a stamp and a signature image", segs: [
      { src: "text", text: "Approved for release.\nReference 2026 0042 0019, total 120.00 (fake)." },
      { src: "image", ctx: "Stamp image", text: "APPROVED Jürgen Beispiel 18.12.2026" },
      { src: "image", ctx: "Signature image", text: "L. Ejemplo" }] },
    { id: "D5", title: "Claim summary", kind: "Text hidden under a white box", segs: [
      { src: "text", text: "Claim summary, page 1 of 1" },
      { src: "covered", text: "Claimant Tomasz Beispiel, account 9000 0000 0844 (fake)" },
      { src: "text", text: "Payout reference 2026 0042 0031" }] },
    { id: "D6", title: "Quarterly note", kind: "Personal data only in metadata", segs: [
      { src: "text", text: "Quarterly note. No personal data in the body." },
      { src: "meta", ctx: "Author", text: "Łucja Przykładowa" }, { src: "meta", ctx: "Title", text: "Notes for Lucía Ejemplo" }] },
    { id: "D7", title: "Formulario de reembolso", kind: "Spanish form with diacritics", segs: [
      { src: "text", text: "Nombre: Lucía Ejemplo\nCuenta 9000 0000 0955 (ficticia)\nCorreo: lucia.ejemplo@example.com" }] },
  ];
  // Hand-marked items that must go: [doc, segment index, type, value, tags]. A space in a value also matches a line break.
  const GOLD = [
    ["D1", 0, "name", "Anna Example", ["plain"]], ["D1", 0, "account", "9000 0000 0412", ["plain"]], ["D1", 0, "email", "anna.example@example.com", ["plain"]], ["D1", 0, "phone", "555-0142", ["plain"]],
    ["D2", 0, "name", "Marek Testowy-Przykład", ["line split", "diacritics"]], ["D2", 0, "account", "9000 0000 0518", ["plain"]], ["D2", 0, "name", "Elena Example", ["line split"]],
    ["D3", 0, "name", "A. Example", ["scanned table"]], ["D3", 1, "account", "9000 0000 0621", ["scanned table"]], ["D3", 3, "name", "Zofia Przykładowa", ["scanned table", "diacritics"]], ["D3", 4, "account", "9000 0000 0733", ["scanned table"]],
    ["D4", 1, "name", "Jürgen Beispiel", ["stamp or signature", "diacritics"]], ["D4", 2, "name", "L. Ejemplo", ["stamp or signature"]],
    ["D5", 1, "name", "Tomasz Beispiel", ["hidden layer"]], ["D5", 1, "account", "9000 0000 0844", ["hidden layer"]],
    ["D6", 1, "name", "Łucja Przykładowa", ["metadata", "diacritics"]], ["D6", 2, "name", "Lucía Ejemplo", ["metadata", "diacritics"]],
    ["D7", 0, "name", "Lucía Ejemplo", ["diacritics"]], ["D7", 0, "account", "9000 0000 0955", ["plain"]], ["D7", 0, "email", "lucia.ejemplo@example.com", ["plain"]],
  ].map(([doc, seg, type, value, tags], i) => {
    const D = DOCS.find((d) => d.id === doc); const text = D.segs[seg].text;
    const m = new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[ \\n]")).exec(text);
    if (!m) throw new Error("gold value not found: " + value);
    return { id: "P" + (i + 1), doc, seg, type, value, tags, start: m.index, end: m.index + m[0].length };
  });
  const TAGS = ["plain", "line split", "scanned table", "stamp or signature", "hidden layer", "metadata", "diacritics"];

  // Detector behaviours. The name lexicon is a stand-in for an NER model: known given names or an initial, then a capitalised surname.
  const LEXICON = ["Anna", "Marek", "Elena", "Zofia", "Tomasz", "Jürgen", "Lucía", "Łucja"];
  const OPTIONS = {
    join: [["no", "match names inside one line only"], ["yes", "join line breaks before matching names"]],
    ocr: [["scans", "OCR scanned pages, skip embedded images"], ["all", "OCR scanned pages and every image (stamps, signatures)"]],
    covered: [["skip", "skip text already under a box (treat as redacted)"], ["detect", "detect text under existing boxes too"]],
    removal: [["overlay", "draw a black box over the text"], ["delete", "delete covered text and pixels from the file"]],
    meta: [["keep", "keep document metadata"], ["strip", "strip document metadata"]],
    letters: [["ascii", "ASCII letters and an ASCII-only name list"], ["unicode", "Unicode letters and the full name list"]],
    account: [["pattern", "any 4-4-4 digit group is an account number"], ["context", "4-4-4 digits only next to an account word or column"]],
  };
  const LABEL = { join: "Line breaks", ocr: "OCR coverage", covered: "Existing white boxes", removal: "Removal", meta: "Metadata", letters: "Letters", account: "Account numbers" };
  const RELEASES = {
    "Release 1": { join: "no", ocr: "scans", covered: "skip", removal: "delete", meta: "strip", letters: "ascii", account: "context" },
    "Release 2": { join: "yes", ocr: "all", covered: "detect", removal: "delete", meta: "keep", letters: "unicode", account: "pattern" },
  };
  let custom = Object.assign({}, RELEASES["Release 2"]);
  let rel = "Release 1";

  function detect(seg, cfg) {
    const out = [];
    const uni = cfg.letters === "unicode";
    const U = uni ? "\\p{Lu}" : "[A-Z]", L = uni ? "\\p{Ll}" : "[a-z]";
    const given = LEXICON.filter((n) => uni || /^[A-Za-z]+$/.test(n)).join("|");
    const sep = cfg.join === "yes" ? "[ \\n]+" : " +";
    const nameRe = new RegExp(`(?<!${L}|${U})(?:${given}|${U}\\.)${sep}${U}${L}+(?:-${U}${L}+)?`, uni ? "gu" : "g");
    const push = (re, type, keep) => { let m; re.lastIndex = 0; while ((m = re.exec(seg.text))) if (!keep || keep(m)) out.push({ start: m.index, end: m.index + m[0].length, type, text: m[0] }); };
    push(nameRe, "name");
    push(/[A-Za-z0-9.]+@example\.com/g, "email");
    push(/\b555-01\d\d\b/g, "phone");
    const kw = /account|konto|cuenta/i;
    push(/\b\d{4} \d{4} \d{4}\b/g, "account", (m) => {
      if (cfg.account === "pattern") return true;
      const lineStart = seg.text.lastIndexOf("\n", m.index) + 1, lineEnd = seg.text.indexOf("\n", m.index);
      return kw.test(seg.text.slice(lineStart, lineEnd < 0 ? undefined : lineEnd)) || kw.test(seg.ctx || "");
    });
    return out;
  }
  function readable(seg, cfg) {
    if (seg.src === "text") return true;
    if (seg.src === "covered") return cfg.covered === "detect";
    if (seg.src === "scan") return true;
    if (seg.src === "image") return cfg.ocr === "all";
    return false;
  }

  function run(cfg) {
    const hits = {}; // doc|seg -> ranges
    DOCS.forEach((D) => D.segs.forEach((S, i) => { hits[D.id + "|" + i] = readable(S, cfg) ? detect(S, cfg) : []; }));
    const items = GOLD.map((g) => {
      const seg = DOCS.find((d) => d.id === g.doc).segs[g.seg];
      if (seg.src === "meta") return Object.assign({ status: cfg.meta === "strip" ? "removed" : "missed" }, g);
      const R = hits[g.doc + "|" + g.seg];
      let need = 0, got = 0;
      for (let k = g.start; k < g.end; k++) { if (/\s/.test(seg.text[k])) continue; need++; if (R.some((r) => k >= r.start && k < r.end)) got++; }
      const status = got === 0 ? "missed" : got < need ? "partial" : cfg.removal === "delete" ? "removed" : "extractable";
      return Object.assign({ status }, g);
    });
    const over = [];
    Object.entries(hits).forEach(([key, R]) => {
      const [doc, si] = key.split("|");
      R.forEach((r) => { if (!GOLD.some((g) => g.doc === doc && g.seg === +si && r.start < g.end && r.end > g.start)) over.push({ doc, seg: +si, text: r.text }); });
    });
    const count = (s) => items.filter((x) => x.status === s).length;
    const byTag = TAGS.map((t) => { const xs = items.filter((x) => x.tags.includes(t)); return { tag: t, n: xs.length, ok: xs.filter((x) => x.status === "removed").length }; });
    return { hits, items, over, removed: count("removed"), missed: count("missed"), partial: count("partial"), extractable: count("extractable"), byTag };
  }

  // Rendering: what the reviewer sees on screen, and what text extraction returns from the saved file.
  function paint(seg, R, cfg, mode) {
    let html = "";
    for (let k = 0; k < seg.text.length; k++) {
      const ch = seg.text[k]; const hit = R.some((r) => k >= r.start && k < r.end);
      if (!hit || ch === "\n") html += ch === "\n" ? "\n" : esc(ch);
      else if (mode === "screen") html += '<span class="rzx-box">' + (ch === " " ? " " : "█") + "</span>";
      else if (cfg.removal === "overlay") html += '<span class="rzx-leak">' + esc(ch) + "</span>";
    }
    return html;
  }
  function segView(D, i, res, cfg, mode) {
    const S = D.segs[i]; const R = res.hits[D.id + "|" + i];
    if (S.src === "meta") {
      if (cfg.meta === "strip") return `<div class="rzx-seg"><span class="rzx-src">metadata ${esc(S.ctx)}</span>(removed)</div>`;
      return `<div class="rzx-seg"><span class="rzx-src">metadata ${esc(S.ctx)}</span><span class="${mode === "screen" ? "" : "rzx-leak"}">${esc(S.text)}</span>${mode === "screen" ? ' <span class="small note">(not shown on the page)</span>' : ""}</div>`;
    }
    const tag = { text: "", covered: "under white box", scan: "scanned cell, " + S.ctx, image: (S.ctx || "image").toLowerCase() }[S.src];
    let body;
    if (S.src === "covered" && mode === "screen") body = '<span class="rzx-white">' + esc(S.text).replace(/[^\s]/g, "&nbsp;") + "</span>";
    else if ((S.src === "image" || S.src === "scan") && mode === "extract") body = paint(S, R, cfg, "extract") + (R.length && cfg.removal === "overlay" ? ' <span class="small note">(pixels kept under the box)</span>' : "");
    else body = paint(S, R, cfg, mode);
    if ((S.src === "image" || S.src === "scan") && mode === "extract" && !R.length) body = esc(S.text) + ' <span class="small note">(image pixels, readable by OCR)</span>';
    return `<div class="rzx-seg">${tag ? `<span class="rzx-src">${esc(tag)}</span>` : ""}${body}</div>`;
  }
  const PILL = { removed: "good", missed: "bad", partial: "warn", extractable: "bad" };
  const WORD = { removed: "removed", missed: "missed", partial: "partly covered", extractable: "covered, still extractable" };

  function render() {
    const cfg = rel === "Custom" ? custom : RELEASES[rel];
    const res = run(cfg); const base = run(RELEASES["Release 1"]);
    $("rzx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("rzx-custom").style.display = rel === "Custom" ? "block" : "none";
    const stat = (v, l, color) => `<div class="card"><div class="stat" style="color:var(--${color})">${v}</div><div class="small note">${l}</div></div>`;
    const leftover = res.missed + res.partial;
    $("rzx-stats").innerHTML = stat(`${res.removed}<small> / ${GOLD.length}</small>`, "marked items fully removed from the file", res.removed === GOLD.length ? "good" : "warn")
      + stat(leftover, `items missed (${res.partial} only partly covered)`, leftover ? "bad" : "good")
      + stat(res.extractable, "items covered on screen but still extractable", res.extractable ? "bad" : "good")
      + stat(res.over.length, "over-redactions (text that was not personal data)", res.over.length ? "warn" : "good");
    if (rel === "Release 1") $("rzx-reg").textContent = "Release 1 is the baseline for regressions.";
    else {
      const fixed = res.items.filter((x, i) => x.status === "removed" && base.items[i].status !== "removed").length;
      const broke = res.items.filter((x, i) => x.status !== "removed" && base.items[i].status === "removed").length;
      $("rzx-reg").textContent = `Against Release 1: ${fixed} item${fixed === 1 ? "" : "s"} now removed, ${broke} item${broke === 1 ? "" : "s"} that Release 1 removed now survive, over-redactions ${base.over.length} → ${res.over.length}.`;
    }
    $("rzx-tags").innerHTML = `<div class="label">Removed by hard place</div><div class="tablewrap rzx-wrap"><table><thead><tr><th>Where the data sits</th><th>Items</th><th>Removed</th></tr></thead><tbody>${res.byTag.map((t) => `<tr><td>${esc(t.tag)}</td><td>${t.n}</td><td><span class="pill ${t.ok === t.n ? "good" : t.ok ? "warn" : "bad"}">${t.ok} / ${t.n}</span></td></tr>`).join("")}</tbody></table></div>`;
    $("rzx-over").innerHTML = `<div class="label">Over-redaction</div>${res.over.length ? `<ul class="small" style="margin:0;padding-left:18px">${res.over.map((o) => `<li><span class="mono">${esc(o.text)}</span> in ${o.doc} (${esc(DOCS.find((d) => d.id === o.doc).title)})</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invoice, order and payout references are not personal data; blacking them out makes the file useless to the reader.</p>` : '<p class="note" style="margin:0">Nothing was redacted that is not on the hand-marked list.</p>'}`;
    const onlyBad = $("rzx-filter").value === "bad";
    $("rzx-docs").innerHTML = DOCS.map((D) => {
      const its = res.items.filter((x) => x.doc === D.id); const bad = its.filter((x) => x.status !== "removed").length + res.over.filter((o) => o.doc === D.id).length;
      if (onlyBad && !bad) return "";
      return `<div class="case ${bad ? "fail" : "pass"}"><div class="row" style="justify-content:space-between"><strong>${D.id} · ${esc(D.title)}</strong><span class="pill ${bad ? "bad" : "good"}">${its.filter((x) => x.status === "removed").length} / ${its.length} removed</span></div><div class="meta">${esc(D.kind)}</div>
        <div class="rzx-pair"><div><div class="label">On screen after redaction</div><pre class="rzx-page">${D.segs.map((_, i) => segView(D, i, res, cfg, "screen")).join("")}</pre></div><div><div class="label">Text extraction of the saved file</div><pre class="rzx-page">${D.segs.map((_, i) => segView(D, i, res, cfg, "extract")).join("")}</pre></div></div>
        <div class="row small" style="margin-top:6px">${its.map((x) => `<span class="pill ${PILL[x.status]}" title="${esc(x.tags.join(", "))}">${x.id} ${esc(x.type)}: ${WORD[x.status]}</span>`).join("")}</div></div>`;
    }).join("") || '<p class="note">Every document passes for this release.</p>';
  }
  function renderStatic() {
    $("rzx-custom").innerHTML = `<div class="label">Build your own release</div><div class="rzx-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rzx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("rzx-marked").innerHTML = `<div class="tablewrap rzx-wrap"><table><thead><tr><th>Id</th><th>Doc</th><th>Type</th><th>Value (fake)</th><th>Hard place</th></tr></thead><tbody>${GOLD.map((g) => `<tr><td class="mono">${g.id}</td><td>${g.doc}</td><td>${g.type}</td><td class="mono">${esc(g.value)}</td><td>${esc(g.tags.join(", "))}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("rzx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("rzx-filter").onchange = render;
    Object.keys(OPTIONS).forEach((k) => ($("rzx-c-" + k).onchange = () => { custom[k] = $("rzx-c-" + k).value; render(); }));
    render();
  });
})();
