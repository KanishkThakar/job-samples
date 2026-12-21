/* Quote template rendering test set (demo). Synthetic deals are laid out on an A4 quote template by a small layout
   model (word wrap, table pagination, font coverage, optional fields, logo contrast). A reference layout gives what the
   finished page must show; two synthetic renderer releases are scored against it. All deals and names are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Page and template geometry in points (A4).
  const PAGE = { w: 595, h: 842, m: 48 }, BOTTOM = PAGE.h - PAGE.m;
  const HEADER_H = 96, FIELD_H = 14, TABLE_HEAD = 22, LINE = 12, ROW_PAD = 8, TOTALS_H = 70, SIGN_H = 90;
  const NAME_COL = 230, NAME_PT = 10;
  // Font coverage, as code point ranges.
  const BASE_FONT = [[0x20, 0x17f]];
  const FALLBACK_FONT = [[0x370, 0x3ff], [0x400, 0x4ff], [0x1e00, 0x1eff], [0x3040, 0x30ff], [0x4e00, 0x9fff]];
  const covered = (cp, fonts) => fonts.some(([a, b]) => cp >= a && cp <= b);
  const wide = (cp) => cp >= 0x3040;
  const textW = (s, pt) => [...s].reduce((t, ch) => t + (wide(ch.codePointAt(0)) ? 1 : 0.5) * pt, 0);
  function wrap(s, width, pt) {
    const lines = []; let cur = "";
    for (const word of s.split(" ")) {
      const next = cur ? cur + " " + word : word;
      if (textW(next, pt) <= width) { cur = next; continue; }
      if (cur) lines.push(cur);
      cur = word;
      while (textW(cur, pt) > width) { let k = 1; while (textW([...cur].slice(0, k + 1).join(""), pt) <= width) k++; lines.push([...cur].slice(0, k).join("")); cur = [...cur].slice(k).join(""); }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // WCAG 2 relative luminance and contrast ratio.
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // Renderer: bug switches model the faults of each synthetic release.
  function render(d, bug) {
    bug = bug || {};
    const fonts = bug.noFallback ? BASE_FONT : BASE_FONT.concat(FALLBACK_FONT);
    const text = [d.org, d.contact, d.address].concat(d.items.map((i) => i.name)).join(" ");
    const missing = [...new Set([...text].filter((ch) => ch !== " " && !covered(ch.codePointAt(0), fonts)))];
    const blocks = []; let page = 1, y = PAGE.m;
    const put = (kind, h) => { blocks.push({ page, y, h, kind }); y += h; };
    put("header", HEADER_H);
    put("client", 3 * FIELD_H);
    let gap = 0;
    d.optional.forEach(([, v]) => { if (v) put("field", FIELD_H); else if (bug.keepEmptyGap) { gap += FIELD_H; y += FIELD_H; } });
    y += 12;
    put("thead", TABLE_HEAD);
    let split = 0, headerOk = true, maxLines = 0;
    d.items.forEach((it) => {
      let n = wrap(it.name, NAME_COL, NAME_PT).length;
      if (bug.clampTwoLines) n = Math.min(n, 2);
      maxLines = Math.max(maxLines, n);
      const h = ROW_PAD + LINE * n;
      if (y + h > BOTTOM) {
        if (bug.splitRows && BOTTOM - y >= ROW_PAD + LINE) { const part = BOTTOM - y; put("row", part); split++; page++; y = PAGE.m; put("row", h - part); headerOk = false; return; }
        page++; y = PAGE.m;
        if (bug.splitRows) headerOk = false; else put("thead", TABLE_HEAD);
      }
      put("row", h);
    });
    [["totals", TOTALS_H], ["sign", SIGN_H]].forEach(([k, h]) => { if (y + h > BOTTOM) { page++; y = PAGE.m; } put(k, h); });
    const behind = d.headerBg, c0 = contrast(d.logo, behind);
    const plate = !bug.noLogoPlate && c0 < 3;
    return { out: { pages: page, split_rows: split, header_every_page: headerOk, name_lines: maxLines, missing_chars: missing, gap_pt: gap, logo_contrast: +(plate ? contrast(d.logo, "#FFFFFF") : c0).toFixed(2) }, blocks, plate, c0 };
  }

  // Synthetic deals paired with a template.
  const R = rng(4417);
  const SHORT = ["Ceramic floor tile, matte", "Grout, grey, 5 kg", "Tile adhesive, 20 kg", "Edge trim, brushed", "Spacer pack", "Sealant tube", "Levelling clips", "Primer, 5 l"];
  const item = (name) => ({ name, qty: 1 + Math.floor(R() * 9) });
  const base = (o) => Object.assign({ contact: "Rena Holloway", address: "14 Quarry Lane, Ashby Vale", optional: [["PO number", "PO 9-2231"], ["Delivery date", "2027-02-15"]], headerBg: "#F4F1EA", logo: "#1F3A5F", items: SHORT.slice(0, 3).map(item) }, o);
  const LONG = "Modular reception counter with cable management, soft-close drawers, frosted privacy screen and oak veneer front panel";
  const DEALS = [
    { id: "t01", tags: ["plain"], title: "Short plain quote, light header", d: base({ org: "Pellory Tiles Ltd" }) },
    { id: "t02", tags: ["long names"], title: "Product name long enough to wrap three lines", d: base({ org: "Ostwick Interiors", items: [item(LONG), item("Delivery and fitting")] }) },
    { id: "t03", tags: ["long tables"], title: "Forty line items across pages", d: base({ org: "Brannoch Builders", items: Array.from({ length: 40 }, (_, i) => item(i % 7 === 3 ? "Porcelain wall tile, gloss white, rectified edge, 30 x 60 cm, box of eight" : SHORT[i % SHORT.length])) }) },
    { id: "t04", tags: ["non-Latin text", "plain"], title: "Accented Latin name the base font covers", d: base({ org: "Ševčík Dœrrbau s.r.o.", contact: "Aurélie Ståhlberg" }) },
    { id: "t05", tags: ["non-Latin text"], title: "Vietnamese company name", d: base({ org: "Công ty Thạch Lựu", contact: "Phạm Thu Vân" }) },
    { id: "t06", tags: ["non-Latin text"], title: "Cyrillic company name", d: base({ org: "Корвента Логистик", contact: "Мира Ольховая" }) },
    { id: "t07", tags: ["non-Latin text", "long tables"], title: "Japanese name on a 26-line quote", d: base({ org: "ミナセ工房", items: Array.from({ length: 26 }, (_, i) => item(SHORT[i % SHORT.length])) }) },
    { id: "t08", tags: ["empty fields"], title: "PO number and delivery date left empty", d: base({ org: "Larkfold Dental", optional: [["PO number", ""], ["Delivery date", ""]] }) },
    { id: "t09", tags: ["hard logos"], title: "Transparent dark logo on a dark header", d: base({ org: "Venmore Analytics", headerBg: "#1B1F2A", logo: "#2B3550" }) },
    { id: "t10", tags: ["hard logos", "plain"], title: "Light logo on a dark header", d: base({ org: "Quessant Audio", headerBg: "#1B1F2A", logo: "#F2F2F2" }) },
  ];
  const GOLD = Object.fromEntries(DEALS.map((x) => [x.id, render(x.d)]));
  const CASES = DEALS.map((x) => ({ id: x.id, title: x.title, tags: x.tags, deal: x, expected: GOLD[x.id].out }));
  const FIELDS = [
    { key: "pages", label: "Pages", type: "num" },
    { key: "split_rows", label: "Rows split across pages", type: "num", critical: true },
    { key: "header_every_page", label: "Table header on every page", type: "bool" },
    { key: "name_lines", label: "Lines of longest name", type: "num", critical: true },
    { key: "missing_chars", label: "Missing characters", type: "set", critical: true },
    { key: "gap_pt", label: "Gap from empty fields (pt)", type: "num" },
    { key: "logo_contrast", label: "Logo contrast", type: "num", tol: 0.01 },
  ];
  const rel = (bug) => Object.fromEntries(DEALS.map((x) => [x.id, render(x.d, bug).out]));
  const RELEASES = {
    "Renderer release A (synthetic)": rel({ noFallback: true, splitRows: true, keepEmptyGap: true, noLogoPlate: true }),
    "Renderer release B (synthetic)": rel({ clampTwoLines: true }),
  };

  const COLORS = { header: "#c9d3e3", client: "#e4e8ef", field: "#eef1f5", thead: "#9fb2cf", row: "#dfe6f1", totals: "#b9d7c2", sign: "#e9dfc6" };
  function thumbs(r, d) {
    const n = Math.max.apply(null, r.blocks.map((b) => b.page)), s = 0.16, W = PAGE.w * s, H = PAGE.h * s;
    let svg = `<svg width="${n * (W + 8)}" height="${H + 2}" viewBox="0 0 ${n * (W + 8)} ${H + 2}" role="img" aria-label="Expected page layout">`;
    for (let p = 1; p <= n; p++) svg += `<rect x="${(p - 1) * (W + 8) + 0.5}" y="0.5" width="${W}" height="${H}" fill="#ffffff" stroke="#888"/>`;
    r.blocks.forEach((b) => { const x = (b.page - 1) * (W + 8) + PAGE.m * s; svg += `<rect x="${x}" y="${b.y * s}" width="${(PAGE.w - 2 * PAGE.m) * s}" height="${Math.max(0.6, b.h * s - 0.6)}" fill="${b.kind === "header" ? d.headerBg : COLORS[b.kind]}"/>`; });
    return svg + "</svg>";
  }
  const renderInput = (c) => { const g = GOLD[c.id], d = c.deal.d;
    return `<div class="small"><b>${esc(d.org)}</b> · ${d.items.length} line items · optional fields: ${d.optional.map(([k, v]) => `${esc(k)} ${v ? esc(v) : "(no value)"}`).join(", ")} · logo <span class="mono">${d.logo}</span> on header <span class="mono">${d.headerBg}</span> (contrast ${g.c0.toFixed(2)}${g.plate ? ", needs a light plate" : ""})</div>
      <div style="margin:6px 0">${thumbs(g, d)}</div><div class="small note">Expected layout: header, client block, table rows, totals and signature, as the reference renders them.</div>`; };

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("eft-rules").innerHTML = `<ul class="small" style="margin:0;padding-left:18px">
      <li>A4 page, ${PAGE.m} pt margins. Item names wrap in a ${NAME_COL} pt column at ${NAME_PT} pt; Latin characters count as half the font size wide, CJK and kana as the full size.</li>
      <li>A row that does not fit moves whole to the next page, which repeats the table header. Totals (${TOTALS_H} pt) and signature (${SIGN_H} pt) never split.</li>
      <li>The template font covers U+0020 to U+017F; a fallback font covers Greek, Cyrillic, Latin Extended Additional, kana and common CJK ideographs. Any character neither covers is missing.</li>
      <li>Empty optional fields collapse. A logo whose contrast with the header is under 3 sits on a white plate.</li></ul>`;
    ReleaseScorer.mount({ mount: "eft-scorer", slug: "extraflowdoc-template-render", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Split row, cut name or missing characters", criticalNote: "Faults a client would see on the first read of the PDF." });
  });
})();
