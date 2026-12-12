/* Slide layout checks (demo). Three synthetic decks with long titles, dense bullets and images, laid out by two
   synthetic generator releases. A checker wraps the text with an estimated font metric and flags text overflow,
   overlapping blocks, blocks off the slide and text below the WCAG 2 contrast minimum, then lists what each
   release fixed and broke. Decks and content are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SW = 960, SH = 540, PAD = 8, INK = "#1d1f24";
  // ---- Text metric: estimated character widths (em) for a plain sans-serif ----
  const cw = (ch) => (/[ilj.,;:!|'\s]/.test(ch) ? 0.28 : /[ftrI()\-]/.test(ch) ? 0.35 : /[mwMW]/.test(ch) ? 0.85 : /[A-Z]/.test(ch) ? 0.66 : /[0-9]/.test(ch) ? 0.56 : 0.52);
  const textW = (s, size, bold) => [...s].reduce((a, ch) => a + cw(ch), 0) * size * (bold ? 1.06 : 1);
  function wrap(text, size, bold, width) {
    const lines = [], words = String(text).split(/\s+/).filter(Boolean); let cur = "", wide = 0;
    for (const w of words) { wide = Math.max(wide, textW(w, size, bold)); const t = cur ? cur + " " + w : w; if (textW(t, size, bold) <= width || !cur) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur); return { lines, wide };
  }
  function measure(b) {
    if (b.kind !== "text") return null;
    const lh = b.size * 1.2, inner = b.w - 2 * PAD;
    if (b.bullets) { let h = 0, wide = 0; const items = b.bullets.map((t) => { const r = wrap(t, b.size, b.bold, inner - b.size); wide = Math.max(wide, r.wide + b.size); h += r.lines.length * lh + b.size * 0.3; return r.lines; }); return { items, h: h - b.size * 0.3, wide, lh, inner }; }
    const r = wrap(b.text, b.size, b.bold, inner); return { items: [r.lines], h: r.lines.length * lh, wide: r.wide, lh, inner };
  }
  // ---- WCAG 2 contrast ----
  const hex = (c) => { const m = c.replace("#", ""); return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)); };
  const toHex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const lum = (c) => { const [r, g, b] = hex(c).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const blend = (top, bottom, alpha) => toHex(hex(top).map((v, i) => alpha * v + (1 - alpha) * hex(bottom)[i]));
  const isLarge = (b) => b.size >= 24 || (b.bold && b.size >= 18.66); // WCAG "large text": 18pt, or 14pt bold

  // ---- Sample decks (synthetic content) ----
  const DECKS = [
    { id: "D1", name: "Quarterly business review", slides: [
      { id: "D1-1", layout: "title", title: "Quarterly business review for the regional logistics and warehousing operations team, fiscal 2027", sub: "Prepared for the operations leadership group" },
      { id: "D1-2", layout: "bullets", title: "What changed this quarter", bullets: ["Dock scheduling moved to 30-minute slots", "Two new carriers on the northern routes", "Returns now processed at one site instead of three", "Overtime hours down for the second quarter running"] },
      { id: "D1-3", layout: "image-bullets", title: "Inbound volume by site and the three changes we made to dock scheduling in October", bullets: ["North site volume up, south flat", "Slot booking opened to carriers", "Late arrivals now rebooked automatically", "Weekend receiving paused"], image: { tone: "#6b8fb5", label: "chart" } } ] },
    { id: "D2", name: "Product launch plan", slides: [
      { id: "D2-1", layout: "bullets", title: "Launch checklist", bullets: ["Pricing page reviewed and signed off by both the finance team and the legal team", "Support macros written and tested for the twelve most likely questions at launch", "In-app announcement translated into four languages", "Sales enablement session recorded and shared", "Status page and incident contacts confirmed", "Billing migration tested end to end on a full copy of the production account data", "Press note embargoed until launch morning", "Rollback plan written down, rehearsed once with support, and owned by a single person", "Customer advisory board briefed a week ahead"] },
      { id: "D2-2", layout: "image-bullets", title: "Pricing tiers", bullets: ["Starter: up to five seats, monthly billing only", "Team: shared workspaces and admin controls", "Business: single sign-on and audit logs", "Annual plans get two months free", "Education and non-profit discount on request", "Seat changes prorated to the day", "All tiers include the same support hours"], image: { tone: "#c9b38a", label: "tier table" } } ] },
    { id: "D3", name: "Field team photo recap", slides: [
      { id: "D3-1", layout: "photo", title: "Spring field day at the north site", image: { tone: "#dfe3e8", label: "photo, light sky" } },
      { id: "D3-2", layout: "image-caption", title: "New sorting line", image: { tone: "#8a9a5b", label: "photo" }, caption: "Photo: line 3 after the retrofit, taken during the second shift" } ] },
  ];
  const SLIDES = DECKS.flatMap((d) => d.slides);

  // ---- Two synthetic generator releases (layout rules) ----
  const T = (id, x, y, w, h, size, text, o = {}) => ({ id, kind: "text", x, y, w, h, size, text, color: INK, ...o });
  function fitTitle(b, min) { const blk = { ...b }; while (blk.size > min && measure(blk).h > blk.h - 2 * PAD) blk.size -= 2; return blk; }
  const LAYOUT = {
    v1(s) {
      const title = T("title", 60, 40, 840, 80, 40, s.title, { bold: true });
      if (s.layout === "title") return [T("title", 80, 180, 800, 110, 48, s.title, { bold: true }), T("subtitle", 80, 300, 800, 50, 24, s.sub, { color: "#5f6368" })];
      if (s.layout === "bullets") return [title, { ...T("body", 60, 140, 840, 360, 24, ""), bullets: s.bullets }];
      if (s.layout === "image-bullets") return [title, { ...T("body", 60, 140, 460, 360, 24, ""), bullets: s.bullets }, { id: "image", kind: "image", x: 560, y: 140, w: 340, h: 300, tone: s.image.tone, label: s.image.label }];
      if (s.layout === "photo") return [{ id: "photo", kind: "image", decor: true, x: 0, y: 0, w: SW, h: SH, tone: s.image.tone, label: s.image.label }, T("title", 60, 400, 840, 90, 44, s.title, { bold: true, color: "#ffffff" })];
      if (s.layout === "image-caption") return [title, { id: "image", kind: "image", x: 180, y: 130, w: 600, h: 330, tone: s.image.tone, label: s.image.label }, T("caption", 180, 470, 600, 40, 14, s.caption, { color: "#a0a4ab" })];
    },
    v2(s) {
      const bl = LAYOUT.v1(s);
      const ti = bl.findIndex((b) => b.id === "title" && !b.color.startsWith("#fff")); if (ti >= 0) bl[ti] = fitTitle(bl[ti], s.layout === "title" ? 32 : 28);   // shrink long titles to fit
      const body = bl.find((b) => b.bullets); if (body && body.bullets.length > 7) body.size = 20;                                                     // smaller text for dense lists
      if (s.layout === "image-bullets") body.w = 520;                                                                                                // wider text column (overlaps the image)
      if (s.layout === "photo") bl.splice(1, 0, { id: "scrim", kind: "shape", decor: true, x: 0, y: 380, w: SW, h: 160, fill: INK, alpha: 0.6 });     // dark band behind the title
      return bl;
    },
  };
  const RELEASES = { "Generator v1 (synthetic)": "v1", "Generator v2 (synthetic)": "v2" };
  const build = (v) => Object.fromEntries(SLIDES.map((s) => [s.id, LAYOUT[v](s)]));

  // ---- The checker ----
  function bgUnder(blocks, b) {
    const cx = b.x + b.w / 2, cy = b.y + Math.min(b.h, 40) / 2; let bg = "#ffffff";
    for (const o of blocks) { if (o === b || o.kind === "text") continue; if (cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h) bg = o.kind === "shape" ? blend(o.fill, bg, o.alpha) : o.tone; }
    return bg;
  }
  function check(blocks) {
    const issues = [], rect = (b) => { const m = measure(b); return { x: b.x, y: b.y, w: Math.max(b.w, m ? m.wide + 2 * PAD : 0), h: Math.max(b.h, m ? m.h + 2 * PAD : 0) }; };
    for (const b of blocks) {
      const m = measure(b); if (!m) continue;
      if (m.h > b.h - 2 * PAD) issues.push({ type: "overflow", ids: [b.id], detail: `${b.id} text needs ${Math.round(m.h)} px of height; the box has ${b.h - 2 * PAD}` });
      if (m.wide > m.inner) issues.push({ type: "overflow", ids: [b.id], detail: `${b.id} has a word ${Math.round(m.wide)} px wide in a ${m.inner} px box` });
      const bg = bgUnder(blocks, b), cr = ratio(b.color, bg), need = isLarge(b) ? 3 : 4.5;
      if (cr < need) issues.push({ type: "contrast", ids: [b.id], detail: `${b.id} ${b.color} on ${bg}: ${cr.toFixed(2)}:1, needs ${need}:1 at ${b.size}px${b.bold ? " bold" : ""}` });
    }
    for (const b of blocks) { const r = rect(b); if (r.x < 0 || r.y < 0 || r.x + r.w > SW || r.y + r.h > SH) issues.push({ type: "off-slide", ids: [b.id], detail: `${b.id} reaches ${Math.round(r.x + r.w)} × ${Math.round(r.y + r.h)} on a ${SW} × ${SH} slide` }); }
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i], b = blocks[j]; if (a.decor || b.decor) continue;
      const A = rect(a), B = rect(b), ox = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x), oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
      if (ox > 0 && oy > 0) issues.push({ type: "overlap", ids: [a.id, b.id], detail: `${a.id} and ${b.id} overlap by ${Math.round(ox)} × ${Math.round(oy)} px` });
    }
    return issues;
  }
  const TYPES = ["overflow", "overlap", "contrast", "off-slide"];
  const keyOf = (sid, x) => `${sid}|${x.type}|${x.ids.join("+")}`;
  function checkDeck(layouts) { return SLIDES.map((s) => ({ s, issues: Array.isArray(layouts[s.id]) ? check(layouts[s.id]) : [{ type: "overflow", ids: ["?"], detail: "no layout for this slide" }] })); }

  // ---- Drawing a slide ----
  function slideSvg(blocks, issues) {
    const bad = new Set(issues.flatMap((x) => x.ids));
    let s = `<svg viewBox="0 0 ${SW} ${SH}" width="100%" style="border:1px solid var(--line);border-radius:6px;background:#fff"><rect width="${SW}" height="${SH}" fill="#fff"/>`;
    for (const b of blocks) {
      if (b.kind === "image") s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${b.tone}"/><text x="${b.x + b.w / 2}" y="${b.y + b.h / 2}" font-size="22" text-anchor="middle" fill="#00000066">${esc(b.label || "image")}</text>`;
      else if (b.kind === "shape") s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${b.fill}" fill-opacity="${b.alpha}"/>`;
      else { const m = measure(b); let y = b.y + PAD + b.size; m.items.forEach((lines) => { lines.forEach((ln, k) => { s += `<text x="${b.x + PAD + (b.bullets ? b.size : 0)}" y="${y.toFixed(1)}" font-size="${b.size}" font-family="Helvetica, Arial, sans-serif"${b.bold ? ' font-weight="700"' : ""} fill="${b.color}">${b.bullets && k === 0 ? `<tspan x="${b.x + PAD}">•</tspan><tspan x="${b.x + PAD + b.size}">${esc(ln)}</tspan>` : esc(ln)}</text>`; y += m.lh; }); y += b.bullets ? b.size * 0.3 : 0; }); }
      s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="${bad.has(b.id) ? "#d4271c" : "#2f5bea"}" stroke-width="${bad.has(b.id) ? 4 : 1.5}" stroke-dasharray="${bad.has(b.id) ? "" : "6 5"}" opacity="${b.decor ? 0 : 0.9}"/>`;
    }
    return s + "</svg>";
  }

  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("al-tabs"), ta = document.getElementById("al-ta"), out = document.getElementById("al-out"), msg = document.getElementById("al-msg");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const base = checkDeck(build(RELEASES[names[0]]));
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(build(RELEASES[cur]), null, 1); draw(); run(); })); };
    const run = () => {
      let L; try { L = JSON.parse(ta.value); if (typeof L !== "object" || Array.isArray(L)) throw new Error("expected an object keyed by slide id, each an array of blocks"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      const res = checkDeck(L), all = res.flatMap((r) => r.issues.map((x) => ({ ...x, sid: r.s.id })));
      const baseKeys = new Set(base.flatMap((r) => r.issues.map((x) => keyOf(r.s.id, x)))), curKeys = new Set(all.map((x) => keyOf(x.sid, x)));
      const isBase = cur === names[0], newly = isBase ? [] : all.filter((x) => !baseKeys.has(keyOf(x.sid, x))), fixed = isBase ? 0 : [...baseKeys].filter((k) => !curKeys.has(k)).length;
      const flagged = res.filter((r) => r.issues.length).length;
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Slides with a layout problem</div><div class="stat">${flagged}/${SLIDES.length}</div><div class="note">${all.length} problems in all</div></div>
        <div class="card"><div class="label">By type</div>${TYPES.map((t) => `<div class="row small" style="justify-content:space-between"><span>${t}</span><span class="mono">${all.filter((x) => x.type === t).length}</span></div>`).join("")}</div>
        <div class="card"><div class="label">${isBase ? "Baseline" : "Against " + esc(names[0])}</div>${isBase ? '<div class="note">Pick another release to compare.</div>' : `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} new</span>` : "0 new"}</div><div class="note">${fixed} problems fixed</div>`}</div></div>
        <div class="grid2" style="margin-top:14px">${res.map((r) => `<div class="card" style="padding:12px"><div class="meta small" style="margin-bottom:6px"><b>${r.s.id}</b> · ${esc(DECKS.find((d) => d.slides.includes(r.s)).name)} · ${r.s.layout}</div>${slideSvg(Array.isArray(L[r.s.id]) ? L[r.s.id] : [], r.issues)}<div style="margin-top:6px">${r.issues.length ? r.issues.map((x) => `<div class="small"><span class="pill ${x.type === "contrast" ? "warn" : "bad"}">${x.type}</span> ${esc(x.detail)}${newly.includes(x) || newly.some((y) => y.sid === r.s.id && keyOf(y.sid, y) === keyOf(r.s.id, x)) ? ' <span class="pill bad">new</span>' : ""}</div>`).join("") : '<span class="pill good">no problems found</span>'}</div></div>`).join("")}</div>`;
    };
    ta.value = JSON.stringify(build(RELEASES[cur]), null, 1); draw(); run();
    document.getElementById("al-go").onclick = run;
  });
})();
