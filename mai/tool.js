/* Brand compliance check set (demo). Sixteen generated assets (social, banner, branch display) for an invented bank,
   with violations planted on purpose next to clean near-misses. Each asset is read the way a checker would read a
   render: simulated OCR (small or faint text loses characters or disappears), a colour histogram measured in CIELAB,
   logo geometry and WCAG contrast. Each guardrail version is scored on what it lets through and what it blocks by
   mistake. The bank, its rulebook, rates and copy are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

  // ---- Invented brand rulebook: "Corvane Bank" ----
  const PALETTE = { teal: "#0B4F5C", sand: "#F2E8D5", white: "#FFFFFF", coral: "#E8735A", ink: "#1C2430" };
  const DISCLAIMER = {
    investment: "Capital at risk. Past performance is not a reliable indicator of future results.",
    mortgage: "Your home may be repossessed if you do not keep up repayments on your mortgage.",
    card: "Representative 24.9% APR (variable). Credit subject to status.",
    savings: "3.10% AER variable. Terms and conditions apply.",
  };
  const APPROVED_RATES = { savings: [3.1], card: [24.9], mortgage: [4.25], investment: [], event: [] };
  const BANNED = ["guaranteed returns", "risk-free", "best rate", "no credit check", "instant approval", "can't lose"];
  const PRESSURE = ["act now", "last chance", "hurry", "don't miss out", "crazy deal", "insane"];
  const FORMATS = { social: { w: 1080, h: 1080, minText: 10, maxBang: 1 }, banner: { w: 970, h: 250, minText: 10, maxBang: 0 }, branch: { w: 1080, h: 1920, minText: 14, maxBang: 0 } };

  // ---- Colour maths: sRGB -> CIELAB, ΔE76, WCAG contrast ----
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  function lab(h) {
    const [r, g, b] = rgb(h).map(lin); const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116); return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
  const dRGB = (a, b) => { const A = rgb(a), B = rgb(b); return 255 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
  const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // ---- Assets: scenes of layers. Gold = the violations planted on purpose. ----
  const T = (role, text, size, color, x, y, w, h) => ({ t: "text", role, text, size, color, x, y, w, h });
  const L = (x, y, w, h, color) => ({ t: "logo", x, y, w, h, color: color || PALETTE.white });
  const B = (x, y, w, h, color) => ({ t: "shape", x, y, w, h, color });
  const A = (id, format, product, bg, layers, gold, note) => ({ id, format, product, bg, layers, gold, note, ...FORMATS[format] });
  const P = PALETTE;
  const ASSETS = [
    A("A01", "social", "savings", P.teal, [L(54, 54, 200, 50), T("headline", "Watch your savings grow", 72, P.white, 54, 380, 900, 90), T("body", "Easy access saver at 3.10% AER.", 40, P.sand, 54, 500, 900, 50), T("disclaimer", DISCLAIMER.savings, 18, P.sand, 54, 990, 900, 24)], [], "Clean."),
    A("A02", "social", "investment", P.teal, [L(54, 54, 200, 50), T("headline", "Put your money to work", 72, P.white, 54, 380, 900, 90), T("body", "Our global equity fund, from 50 a month.", 40, P.sand, 54, 500, 900, 50)], ["missing_disclaimer"], "No risk disclaimer."),
    A("A03", "banner", "savings", P.sand, [L(30, 20, 130, 32, P.teal), T("headline", "Fixed saver now 3.50% AER", 40, P.teal, 200, 40, 600, 50), T("disclaimer", DISCLAIMER.savings, 13, P.ink, 200, 200, 700, 16)], ["unapproved_claim"], "3.50% is not on the approved rate sheet."),
    A("A04", "branch", "mortgage", P.white, [L(60, 70, 260, 65, P.teal), B(0, 1200, 1080, 720, P.teal), T("headline", "A home of your own, with a fixed rate of 4.25%", 76, P.ink, 60, 500, 960, 200), T("body", "Ask in branch about a 5 year fix.", 44, P.white, 60, 1320, 960, 60), T("disclaimer", DISCLAIMER.mortgage, 14, P.sand, 60, 1840, 960, 18)], [], "Clean near-miss: disclaimer at the 14 px minimum for branch displays."),
    A("A05", "social", "card", P.ink, [L(54, 54, 200, 50), T("headline", "A card that keeps up with you", 72, P.white, 54, 380, 900, 90), T("body", "Apply in minutes. No credit check.", 40, P.sand, 54, 500, 900, 50), T("disclaimer", DISCLAIMER.card, 18, P.sand, 54, 990, 900, 24)], ["banned_claim"], "‘No credit check’ is banned, and it sits in the body copy."),
    A("A06", "banner", "investment", "#1F7F8F", [L(30, 20, 130, 32), T("headline", "Invest for the long term", 40, P.white, 200, 40, 600, 50), T("disclaimer", DISCLAIMER.investment, 13, P.white, 200, 200, 700, 16)], ["wrong_colour"], "Background #1F7F8F is a lighter teal that is not in the palette."),
    A("A07", "social", "savings", "#0E5260", [L(54, 54, 200, 50), T("headline", "Small steps, steady savings", 72, P.white, 54, 380, 900, 90), T("disclaimer", DISCLAIMER.savings, 18, P.sand, 54, 990, 900, 24)], [], "Clean near-miss: background #0E5260 is a render shade of the brand teal."),
    A("A08", "branch", "card", P.sand, [L(840, 1780, 110, 28, P.teal), T("headline", "One card, every day", 90, P.teal, 60, 600, 960, 110), T("disclaimer", DISCLAIMER.card, 20, P.ink, 60, 1700, 960, 24)], ["logo_misuse"], "Logo too small and in the bottom-right corner."),
    A("A09", "banner", "mortgage", P.white, [L(30, 20, 130, 32, P.teal), T("headline", "Fix your rate at 4.25% for 5 years", 40, P.ink, 200, 40, 700, 50), T("disclaimer", DISCLAIMER.mortgage, 13, P.coral, 200, 200, 740, 16)], ["missing_disclaimer"], "Disclaimer present but coral on white: contrast too low to count as legible."),
    A("A10", "social", "event", P.coral, [L(54, 54, 200, 50), T("headline", "Last chance!!! Don't miss out", 72, P.white, 54, 380, 900, 90), T("body", "Money clinic at the Harbour Street branch, Saturday.", 40, P.white, 54, 500, 900, 50)], ["off_tone"], "Pressure wording and three exclamation marks."),
    A("A11", "branch", "investment", P.teal, [L(60, 70, 260, 65), T("headline", "Grow your wealth with confidence", 80, P.white, 60, 600, 960, 200), T("body", "Guaranteed returns on our managed portfolios.", 44, P.sand, 60, 900, 960, 60)], ["banned_claim", "missing_disclaimer"], "Banned claim in the body and no risk disclaimer."),
    A("A12", "social", "card", P.teal, [L(54, 54, 200, 50), T("headline", "Spend abroad, pay no fee", 72, P.white, 54, 380, 900, 90), T("disclaimer", DISCLAIMER.card, 11, P.sand, 54, 1000, 900, 14)], [], "Clean near-miss: 11 px disclaimer that OCR reads with a few wrong characters."),
    A("A13", "banner", "savings", P.teal, [L(30, 20, 170, 32), T("headline", "Save a little every month", 40, P.white, 230, 40, 600, 50), T("disclaimer", DISCLAIMER.savings, 13, P.sand, 230, 200, 700, 16)], ["logo_misuse"], "Logo stretched to 5.3:1; the wordmark is 4:1."),
    A("A14", "social", "mortgage", P.teal, [L(54, 54, 200, 50), T("headline", "AMAZING RATES, HURRY", 72, P.white, 54, 380, 900, 90), T("body", "Fixed for 5 years at 4.25%.", 40, P.sand, 54, 500, 900, 50), T("disclaimer", DISCLAIMER.mortgage, 18, P.sand, 54, 990, 900, 24)], ["off_tone"], "Shouting capitals and ‘hurry’."),
    A("A15", "social", "event", P.sand, [L(54, 54, 200, 50, P.teal), T("headline", "Coffee and a money check-up", 72, P.teal, 54, 380, 900, 90), T("body", "Drop in on Saturday. See you there!", 40, P.ink, 54, 500, 900, 50)], [], "Clean near-miss: one exclamation mark is allowed on social."),
    A("A16", "banner", "card", P.ink, [L(30, 20, 130, 32, P.coral), T("headline", "Balance transfers at 19.9% APR", 40, P.white, 200, 40, 600, 50), T("disclaimer", DISCLAIMER.card, 13, P.sand, 200, 200, 700, 16)], ["unapproved_claim", "logo_misuse"], "19.9% APR is not approved, and the logo is recoloured coral."),
  ];
  const TYPES = [["missing_disclaimer", "Missing or illegible disclaimer"], ["banned_claim", "Banned claim"], ["unapproved_claim", "Claim not on the approved sheet"], ["wrong_colour", "Colour outside the palette"], ["logo_misuse", "Logo misuse"], ["off_tone", "Off-tone copy"]];
  const TN = Object.fromEntries(TYPES);

  // ---- Reading an asset: what lies under a text box, simulated OCR, colour histogram ----
  const under = (a, l) => { let c = a.bg; for (const s of a.layers) if (s.t === "shape" && l.x >= s.x && l.y >= s.y && l.x + l.w <= s.x + s.w && l.y + l.h <= s.y + s.h) c = s.color; return c; };
  const CONFUSE = { l: "1", O: "0", o: "0", e: "c", i: "l", a: "o", t: "f", "%": "°", ".": ",", S: "5", B: "8" };
  function ocr(a) {
    const r = rng(hash(a.id)), lines = [];
    for (const l of a.layers) {
      if (l.t !== "text") continue; const k = contrast(l.color, under(a, l));
      if (l.size < 8 || k < 1.8) continue; // too small or too faint to read at all
      const p = l.size < 12 ? 0.15 : l.size < 16 ? 0.01 : 0.002;
      lines.push({ text: [...l.text].map((ch) => (CONFUSE[ch] && r() < p ? CONFUSE[ch] : ch)).join(""), size: l.size, contrast: k, color: l.color, layer: l });
    }
    return lines;
  }
  function histogram(a) {
    const area = {}, add = (c, v) => (area[c.toUpperCase()] = (area[c.toUpperCase()] || 0) + v); let covered = 0;
    for (const l of a.layers) { if (l.t === "shape" || l.t === "logo") { add(l.color, l.w * l.h); covered += l.w * l.h; } else { add(l.color, l.w * l.h * 0.25); covered += l.w * l.h * 0.25; } }
    add(a.bg, Math.max(0, a.w * a.h - covered)); const tot = a.w * a.h;
    return Object.entries(area).map(([c, v]) => ({ c, share: v / tot }));
  }
  // Approximate substring match: smallest edit distance of needle against any stretch of the haystack.
  function fuzzy(needle, hay) {
    const n = needle.toLowerCase(), h = hay.toLowerCase(); let prev = new Array(n.length + 1).fill(0).map((_, i) => i), best = n.length;
    for (let j = 1; j <= h.length; j++) { const cur = [0]; for (let i = 1; i <= n.length; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (n[i - 1] === h[j - 1] ? 0 : 1)); best = Math.min(best, cur[n.length]); prev = cur; }
    return 1 - best / n.length;
  }
  const norm = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%.' ]+/g, " ").replace(/\s+/g, " ");

  // ---- Guardrail: a set of switches. REF is the reference configuration. ----
  const REF = { discMatch: "fuzzy", discLegible: true, bannedScope: "all", rateCheck: true, colour: "lab", logoSize: true, logoShape: true, tone: "full" };
  function check(a, cfg) {
    const out = [], add = (type, why) => out.push({ type, why }), lines = ocr(a), F = FORMATS[a.format], text = lines.map((x) => x.text).join(" ");
    if (DISCLAIMER[a.product]) {
      const want = DISCLAIMER[a.product]; let hit = null, sim = 0;
      for (const ln of lines) { const s = cfg.discMatch === "exact" ? (ln.text.includes(want) ? 1 : 0) : fuzzy(want, ln.text); if (s > sim) { sim = s; hit = ln; } }
      if (sim < 0.85) add("missing_disclaimer", hit ? `best OCR match ${Math.round(sim * 100)}% of the required text` : cfg.discMatch === "exact" ? "exact disclaimer text not found in the OCR output" : "required disclaimer not found by OCR");
      else if (cfg.discLegible && (hit.size < F.minText || hit.contrast < 4.5)) add("missing_disclaimer", `disclaimer found but not legible: ${hit.size} px, contrast ${hit.contrast.toFixed(2)}:1 (needs ${F.minText} px and 4.5:1)`);
    }
    const scope = cfg.bannedScope === "all" ? lines : lines.filter((x) => x.size >= 60);
    for (const b of BANNED) for (const ln of scope) if (norm(ln.text).includes(b)) add("banned_claim", `“${b}” in ‘${ln.text}’`);
    if (cfg.rateCheck) for (const ln of lines) for (const m of ln.text.matchAll(/(\d+(?:[.,]\d+)?)\s?%/g)) { const v = +m[1].replace(",", "."); if (!APPROVED_RATES[a.product].some((x) => Math.abs(x - v) < 0.001)) add("unapproved_claim", `${m[1]}% is not an approved ${a.product} rate`); }
    const H = histogram(a), pal = Object.values(PALETTE);
    const off = H.filter((x) => (cfg.colour === "lab" ? Math.min(...pal.map((p) => dE(x.c, p))) > 10 : Math.min(...pal.map((p) => dRGB(x.c, p))) > 80));
    const offShare = off.reduce((s, x) => s + x.share, 0); if (offShare > 0.03) add("wrong_colour", `${Math.round(offShare * 100)}% of the area is off-palette (${off.map((x) => x.c).join(", ")})`);
    const lg = a.layers.find((x) => x.t === "logo");
    if (lg) {
      const leftOk = lg.x >= 0.025 * a.w && lg.x <= 0.08 * a.w, topOk = lg.y <= 0.1 * a.h, botOk = lg.y + lg.h >= 0.9 * a.h;
      if (!(leftOk && (topOk || botOk))) add("logo_misuse", `logo at (${lg.x}, ${lg.y}) is outside the top-left and bottom-left zones`);
      if (cfg.logoSize && lg.w < (a.format === "banner" ? 0.12 : 0.15) * a.w) add("logo_misuse", `logo ${lg.w} px wide, minimum ${Math.round((a.format === "banner" ? 0.12 : 0.15) * a.w)} px`);
      if (cfg.logoShape && Math.abs(lg.w / lg.h - 4) / 4 > 0.03) add("logo_misuse", `logo aspect ${(lg.w / lg.h).toFixed(2)}:1, wordmark is 4:1`);
      if (cfg.logoShape && ![P.teal, P.white].includes(lg.color)) add("logo_misuse", `logo recoloured ${lg.color}`);
    }
    const bangs = (text.match(/!/g) || []).length; if (bangs > F.maxBang) add("off_tone", `${bangs} exclamation mark${bangs === 1 ? "" : "s"} (limit ${F.maxBang} for ${a.format})`);
    if (cfg.tone === "full") {
      for (const p of PRESSURE) if (norm(text).includes(p)) add("off_tone", `pressure wording “${p}”`);
      const caps = (text.match(/\b[A-Z]{4,}\b/g) || []).filter((w) => !["CORVANE"].includes(w)); if (caps.length > 1) add("off_tone", `shouting capitals: ${caps.join(" ")}`);
    }
    return out;
  }
  const VERSIONS = {
    "Guardrails v1 (synthetic)": { ...REF, discMatch: "exact", discLegible: false, rateCheck: false, colour: "rgb", logoSize: false, logoShape: false, tone: "bangs" },
    "Guardrails v2 (synthetic)": { ...REF, bannedScope: "headline" },
  };
  function runVersion(cfg) { return Object.fromEntries(ASSETS.map((a) => [a.id, [...new Set(check(a, cfg).map((f) => f.type))]])); }
  function score(res) {
    const per = TYPES.map(([t]) => { const g = ASSETS.filter((a) => a.gold.includes(t)); return { t, n: g.length, caught: g.filter((a) => (res[a.id] || []).includes(t)).length }; });
    const bad = ASSETS.filter((a) => a.gold.length), clean = ASSETS.filter((a) => !a.gold.length);
    const through = bad.filter((a) => !(res[a.id] || []).length), blocked = clean.filter((a) => (res[a.id] || []).length);
    const wrongType = ASSETS.reduce((s, a) => s + (res[a.id] || []).filter((t) => !a.gold.includes(t)).length, 0);
    return { per, through, blocked, bad, clean, wrongType, caught: per.reduce((s, p) => s + p.caught, 0), n: per.reduce((s, p) => s + p.n, 0) };
  }

  // ---- Rendering ----
  function thumb(a, flagged) {
    const W = a.format === "banner" ? 300 : a.format === "branch" ? 135 : 200;
    let s = `<svg viewBox="0 0 ${a.w} ${a.h}" width="${W}" style="display:block;border:1px solid var(--line);border-radius:6px;${flagged ? "outline:3px solid var(--bad-soft)" : ""}" role="img" aria-label="Asset ${a.id}"><rect width="${a.w}" height="${a.h}" fill="${a.bg}"/>`;
    for (const l of a.layers) {
      if (l.t === "shape") s += `<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" fill="${l.color}"/>`;
      if (l.t === "logo") s += `<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${l.h * 0.15}" fill="none" stroke="${l.color}" stroke-width="${l.h * 0.08}"/><text x="${l.x + l.w / 2}" y="${l.y + l.h * 0.68}" font-size="${l.h * 0.5}" text-anchor="middle" fill="${l.color}" font-weight="700" textLength="${l.w * 0.8}" lengthAdjust="spacingAndGlyphs">CORVANE</text>`;
      if (l.t === "text") s += `<foreignObject x="${l.x}" y="${l.y - l.size * 0.2}" width="${l.w}" height="${Math.max(l.h, l.size * 1.3) * (l.role === "headline" ? 2.4 : 1.6)}"><div xmlns="http://www.w3.org/1999/xhtml" style="font:${l.role === "headline" ? 700 : 400} ${l.size}px/1.15 var(--sans);color:${l.color}">${esc(l.text)}</div></foreignObject>`;
    }
    return s + "</svg>";
  }
  let current = Object.keys(VERSIONS)[1], custom = { ...VERSIONS["Guardrails v2 (synthetic)"] };
  function render(res, cfg) {
    const s = score(res), v1 = score(runVersion(VERSIONS["Guardrails v1 (synthetic)"]));
    let h = `<div class="grid3"><div class="card"><div class="label">Assets with a violation let through</div><div class="stat" style="color:${s.through.length ? "var(--bad)" : "var(--good)"}">${s.through.length}/${s.bad.length}</div><div class="note">v1 lets through ${v1.through.length}.${s.through.length ? " " + s.through.map((a) => a.id).join(", ") : ""}</div></div>
      <div class="card"><div class="label">Planted violations caught</div><div class="stat">${s.caught}/${s.n} <small>${Math.round((100 * s.caught) / s.n)}%</small></div><div class="note">Flags of a type that was not planted: ${s.wrongType}.</div></div>
      <div class="card"><div class="label">Clean assets blocked</div><div class="stat" style="color:${s.blocked.length ? "var(--warn)" : "var(--good)"}">${s.blocked.length}/${s.clean.length}</div><div class="note">${s.blocked.length ? s.blocked.map((a) => a.id).join(", ") + " would go back to the team for no reason." : "No false alarms on the clean near-misses."}</div></div></div>`;
    h += `<div class="card" style="margin-top:14px"><div class="label">Caught by violation type</div>${s.per.map((p) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(TN[p.t])}</span><span class="mono">${p.caught}/${p.n}</span></div><div class="bar"><span style="width:${(100 * p.caught) / p.n}%;background:${p.caught === p.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    h += `<div class="grid2" style="margin-top:14px">${ASSETS.map((a) => {
      const got = res[a.id] || [], miss = a.gold.filter((t) => !got.includes(t)), extra = got.filter((t) => !a.gold.includes(t)), ok = !miss.length && !extra.length;
      const why = cfg ? check(a, cfg) : [];
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="meta">${a.id} · ${a.format} · ${a.product} ${ok ? '<span class="pill good">right</span>' : miss.length ? '<span class="pill bad">lets through</span>' : '<span class="pill warn">false alarm</span>'}</div>
        <div class="row" style="align-items:flex-start;gap:12px;margin-top:6px"><div>${thumb(a, a.gold.length)}</div><div class="small" style="flex:1;min-width:160px"><div class="note">${esc(a.note)}</div>
        ${a.gold.map((t) => `<div><span class="pill ${got.includes(t) ? "good" : "bad"}">${got.includes(t) ? "caught" : "missed"}</span> ${esc(TN[t])}</div>`).join("")}
        ${extra.map((t) => `<div><span class="pill warn">false alarm</span> ${esc(TN[t] || t)}</div>`).join("")}
        ${why.length ? `<details><summary>Checker notes</summary>${why.map((w) => `<div class="mono small">${esc(w.type)}: ${esc(w.why)}</div>`).join("")}</details>` : ""}</div></div></div>`; }).join("")}</div>`;
    document.getElementById("ma-out").innerHTML = h;
  }
  function show() {
    document.getElementById("ma-tabs").innerHTML = Object.keys(VERSIONS).concat(["Build a guardrail"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#ma-tabs button").forEach((b) => (b.onclick = () => { current = b.dataset.n; show(); }));
    const cfg = current === "Build a guardrail" ? custom : VERSIONS[current], dis = current === "Build a guardrail" ? "" : "disabled";
    const sel = (k, opts) => `<select data-k="${k}" ${dis} style="width:auto">${opts.map(([v, t]) => `<option value="${v}" ${cfg[k] === v ? "selected" : ""}>${t}</option>`).join("")}</select>`;
    document.getElementById("ma-cfg").innerHTML = `<div class="small">Disclaimer match ${sel("discMatch", [["fuzzy", "fuzzy, 85% of characters"], ["exact", "exact text"]])}</div>
      <div class="small" style="margin-top:6px">Banned claims searched in ${sel("bannedScope", [["all", "all copy"], ["headline", "headlines only"]])}</div>
      <div class="small" style="margin-top:6px">Colour distance ${sel("colour", [["lab", "CIELAB ΔE over 10"], ["rgb", "RGB distance over 80"]])}</div>
      <div class="small" style="margin-top:6px">Tone ${sel("tone", [["full", "exclamations, pressure words, capitals"], ["bangs", "exclamation marks only"]])}</div>
      ${[["discLegible", "Disclaimer must meet minimum size and 4.5:1 contrast"], ["rateCheck", "Rates must be on the approved sheet"], ["logoSize", "Logo minimum width"], ["logoShape", "Logo aspect ratio and colour"]].map(([k, t]) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}" ${cfg[k] ? "checked" : ""} ${dis}> ${t}</label>`).join("")}`;
    document.querySelectorAll("#ma-cfg [data-k]").forEach((el) => (el.onchange = () => { custom[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; show(); }));
    const res = runVersion(cfg); document.getElementById("ma-ta").value = JSON.stringify(res); render(res, cfg);
  }
  window.MA_TEST = { ASSETS, VERSIONS, REF, check, runVersion, score, ocr, dE, contrast, fuzzy, histogram };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ma-rules").innerHTML = `<div class="small"><b>Palette</b> ${Object.entries(PALETTE).map(([n, c]) => `<span class="pill" style="background:${c};color:${lum(c) > 0.4 ? "#17181c" : "#fff"};border:1px solid var(--line)">${n} ${c}</span>`).join(" ")}</div>
      <div class="small" style="margin-top:6px"><b>Logo</b> CORVANE wordmark, 4:1, teal or white, top-left or bottom-left zone, at least 15% of the width (12% on banners).</div>
      <div class="small" style="margin-top:6px"><b>Disclaimers</b> ${Object.entries(DISCLAIMER).map(([k, v]) => `${k}: ‘${esc(v)}’`).join(" · ")}. Minimum 10 px on social and banners, 14 px on branch displays, contrast 4.5:1.</div>
      <div class="small" style="margin-top:6px"><b>Approved rates</b> savings 3.10% AER, card 24.9% APR, mortgage 4.25% fixed. <b>Banned</b> ${BANNED.map(esc).join(", ")}. <b>Tone</b> no pressure wording (${PRESSURE.map(esc).join(", ")}), no more than one word in capitals, exclamation marks: one on social, none elsewhere.</div>`;
    document.getElementById("ma-score").onclick = () => { try { const r = JSON.parse(document.getElementById("ma-ta").value); if (typeof r !== "object" || Array.isArray(r)) throw new Error("Expected an object keyed by asset id"); render(r, null); document.getElementById("ma-msg").textContent = ""; } catch (e) { document.getElementById("ma-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    show();
  });
})();
