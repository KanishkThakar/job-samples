/* Printed light inspection test set (demo). Synthetic luminance captures of printed light cards (device off,
   NFC reader flat, reader tilted 45°, after an ageing run) with planted traps, hand-marked pass/fail, defect
   location and genuine/copy labels, a configurable inspector, and a scorer for any inspection version.
   Every card, pattern, number and spec limit is invented. Optics used: a matte surface under illuminance E has
   luminance ρE/π; an ideal diffuse (Lambertian) emitter keeps its luminance when tilted, only its projected width
   shrinks by cos θ; flux through a small receive coil in a uniform field scales with cos θ. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  const W = 128, H = 80, CARD_MM = [85.6, 54]; // capture size in px; ID-1 card size in mm
  const LNOM = 100, V_TH = 2.6, V_SAT = 4.0, RHO = 0.6, RHO_BG = 0.05, NOISE = 1.0; // cd/m², volts (placeholders), reflectances
  const bright = (V) => Math.min(1, Math.max(0, (V - V_TH) / (V_SAT - V_TH)));
  const PANEL = [0.40, 0.95, 0.20, 0.90], CODE = [0.05, 0.33, 0.20, 0.90], COLS = 4, ROWS = 8, DOT_MM = 1.5;
  const TICKS = Array.from({ length: 9 }, (_, i) => 0.08 + i * 0.105), TICK_V = [0.04, 0.10], TICK_HALF = 0.012;
  const cellC = (c, r) => [CODE[0] + ((c + 0.5) * (CODE[1] - CODE[0])) / COLS, CODE[2] + ((r + 0.5) * (CODE[3] - CODE[2])) / ROWS];
  const BRAND = (() => { const R = rng(4242); return Array.from({ length: COLS * ROWS }, () => (R() < 0.5 ? 1 : 0)); })();
  const flip = (bits, idx) => bits.map((b, i) => (idx.includes(i) ? 1 - b : b));
  const mmDist = (u, v, uc, vc) => Math.hypot((u - uc) * CARD_MM[0], (v - vc) * CARD_MM[1]);
  const inR = (u, v, r) => u >= r[0] && u <= r[1] && v >= r[2] && v <= r[3];

  // Items. gold = marked by hand: verdict, genuine, defect box in capture px [x0,y0,x1,y1] or null.
  const CODE_BOX = [6, 16, 43, 72];
  const ITEMS = [
    { id: "P01", title: "Good card, dark studio", tags: ["good"], gold: { verdict: "pass", genuine: true, box: null } },
    { id: "P02", title: "Good card captured next to a window", tags: ["good", "ambient"], E0: 300, Eg: 120, gold: { verdict: "pass", genuine: true, box: null } },
    { id: "P03", title: "Good card, ages evenly", tags: ["good", "ageing"], aged: () => 0.8, gold: { verdict: "pass", genuine: true, box: null } },
    { id: "P04", title: "Good card, dimmer but lit with the reader at 45°", tags: ["good", "nfc angle"], V0: 4.9, gold: { verdict: "pass", genuine: true, box: null } },
    { id: "P05", title: "Good card, slight gradient inside spec", tags: ["good"], fx: (u) => 0.85 + (0.15 * (u - 0.4)) / 0.55, gold: { verdict: "pass", genuine: true, box: null } },
    { id: "P06", title: "Screen-printing void in the top-right corner", tags: ["dark spot"], fx: (u, v) => (mmDist(u, v, 0.88, 0.30) < 3.5 ? 0.15 : 1), gold: { verdict: "fail", genuine: true, box: [107, 18, 119, 30] } },
    { id: "P07", title: "Brightness falls off towards the left", tags: ["uneven"], fx: (u) => 0.5 + (0.5 * (u - 0.4)) / 0.55, gold: { verdict: "fail", genuine: true, box: [51, 16, 71, 72] } },
    { id: "P08", title: "Even at 0 h, right edge fades after ageing", tags: ["ageing"], aged: (u) => 0.85 * (1 - 0.7 * Math.exp(-(0.95 - u) / 0.06)), gold: { verdict: "fail", genuine: true, box: [108, 16, 122, 72] } },
    { id: "P09", title: "Weak lower-left area, captured next to a window", tags: ["ambient", "uneven"], E0: 300, Eg: 120, fx: (u, v) => (u <= 0.58 && v >= 0.62 ? 0.55 : 1), gold: { verdict: "fail", genuine: true, box: [51, 49, 75, 72] } },
    { id: "P10", title: "Card bent 40° during lamination", tags: ["bent card"], bend: { ub: 0.72, deg: 40 }, gold: { verdict: "fail", genuine: true, box: [87, 0, 101, 80] } },
    { id: "P11", title: "Weak NFC antenna: full at 0°, nearly off at 45°", tags: ["nfc angle"], V0: 4.1, gold: { verdict: "fail", genuine: true, box: null } },
    { id: "P12", title: "Near-copy: two code dots differ", tags: ["copy"], code: flip(BRAND, [9, 27]), gold: { verdict: "fail", genuine: false, box: CODE_BOX } },
    { id: "P13", title: "Copy: right code, printed mask over a plain emitter", tags: ["copy"], mask: true, E0: 60, gold: { verdict: "fail", genuine: false, box: CODE_BOX } },
  ];

  // Image formation. Returns luminance (cd/m²) per pixel for frame kind: off | on0 | on45 | aged.
  function frame(it, kind) {
    const R = rng(hash(it.id + kind)); const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());
    const V = (it.V0 || 5.6) * (kind === "on45" ? Math.cos(Math.PI / 4) : 1);
    const lum = kind === "off" ? 0 : LNOM * bright(V);
    const code = it.code || BRAND; const out = new Float32Array(W * H);
    const cb = it.bend ? Math.cos((it.bend.deg * Math.PI) / 180) : 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const xs = (x + 0.5) / W, v = (y + 0.5) / H;
      const u = it.bend && xs > it.bend.ub ? it.bend.ub + (xs - it.bend.ub) / cb : xs; // foreshortening of the tilted part
      const E = (it.E0 || 20) + (it.Eg || 0) * (1 - Math.min(u, 1));
      if (u > 1) { out[y * W + x] = (RHO_BG * E) / Math.PI + NOISE * gauss(); continue; }
      let rho = RHO, emit = 0;
      if (inR(u, v, PANEL)) emit = 1;
      if (v >= TICK_V[0] && v <= TICK_V[1] && TICKS.some((t) => Math.abs(u - t) <= TICK_HALF)) emit = 1;
      if (inR(u, v, CODE)) {
        const c = Math.min(COLS - 1, Math.floor(((u - CODE[0]) / (CODE[1] - CODE[0])) * COLS)), r = Math.min(ROWS - 1, Math.floor(((v - CODE[2]) / (CODE[3] - CODE[2])) * ROWS));
        const [uc, vc] = cellC(c, r); const inDot = mmDist(u, v, uc, vc) < DOT_MM; const bit = code[r * COLS + c];
        if (it.mask) { rho = inDot && bit ? RHO : 0.15; emit = inDot && bit ? 1 : 0.03; } else emit = inDot && bit ? 1 : 0;
      }
      let f = emit ? (it.fx && inR(u, v, PANEL) ? it.fx(u, v) : 1) : 0; // panel defects stay in the panel
      if (kind === "aged") f *= it.aged ? it.aged(u, v) : 0.85;
      out[y * W + x] = (rho * E) / Math.PI + lum * emit * f + NOISE * gauss(); // Lambertian: no cos θ on luminance
    }
    return out;
  }
  const FR = {}; const frames = (it) => (FR[it.id] = FR[it.id] || { off: frame(it, "off"), on0: frame(it, "on0"), on45: frame(it, "on45"), aged: frame(it, "aged") });

  // ---------- Inspector ----------
  const REF = { ambient: "subtract", aged: "check", angle: "lit", geometry: "check", code: "exact+hidden", origin: "top" };
  const OPTIONS = {
    ambient: [["subtract", "Subtract the device-off frame"], ["raw", "Use the lit frame as captured"]],
    aged: [["check", "Inspect the aged frame too"], ["skip", "Only the 0 h frame"]],
    angle: [["lit", "45° frame must light (≥ 30 % of 0°)"], ["strict", "45° frame must match 0° (≥ 90 %)"], ["skip", "No 45° check"]],
    geometry: [["check", "Check the tick ruler spacing (±10 %)"], ["skip", "No geometry check"]],
    code: [["exact+hidden", "Exact code, and invisible when off"], ["exact", "Exact code only"], ["ninety", "≥ 90 % of code dots match"], ["skip", "No code check"]],
    origin: [["top", "Location origin top-left (as annotated)"], ["bottom", "Location origin bottom-left"]],
  };
  const OPT_LABEL = { ambient: "Ambient light", aged: "Ageing", angle: "NFC reader angle", geometry: "Bent card", code: "Authentication pattern", origin: "Reported location" };
  const SPEC = { U: 0.70, spot: 0.6, lit45: 0.30, strict45: 0.90, tick: 0.10, codeVis: 0.2 }; // invented limits
  const quant = (a, q) => { const s = Array.from(a).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  function panelStats(img) {
    const x0 = Math.floor(0.38 * W), x1 = Math.ceil(0.97 * W), y0 = Math.floor(0.16 * H), y1 = Math.ceil(0.94 * H); const reg = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) reg.push(img[y * W + x]);
    const p10 = quant(reg, 0.1), thr = p10 + 0.2 * (quant(reg, 0.9) - p10); const lit = (x, y) => img[y * W + x] > thr;
    const cols = [], rows = [];
    for (let x = x0; x < x1; x++) { let n = 0; for (let y = y0; y < y1; y++) n += lit(x, y); if (n >= 0.5 * (y1 - y0) * 0.7) cols.push(x); }
    const bx0 = cols[0], bx1 = cols[cols.length - 1];
    for (let y = y0; y < y1; y++) { let n = 0; for (let x = bx0; x <= bx1; x++) n += lit(x, y); if (n >= 0.5 * (bx1 - bx0 + 1)) rows.push(y); }
    const by0 = rows[0], by1 = rows[rows.length - 1]; const B = 7, blocks = [];
    for (let y = by0; y + B - 1 <= by1; y += B) for (let x = bx0; x + B - 1 <= bx1; x += B) { let s = 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) s += img[(y + j) * W + x + i]; blocks.push({ m: s / (B * B), cx: x + B / 2, cy: y + B / 2 }); }
    const ms = blocks.map((b) => b.m), med = quant(ms, 0.5), mx = Math.max(...ms); const worst = blocks.reduce((a, b) => (b.m < a.m ? b : a));
    return { U: worst.m / mx, worstRel: worst.m / med, worst, med, mean: ms.reduce((a, b) => a + b, 0) / ms.length, bbox: [bx0, by0, bx1, by1] };
  }
  function ticks(img) {
    const ya = Math.floor(TICK_V[0] * H), yb = Math.ceil(TICK_V[1] * H); const prof = [];
    for (let x = 0; x < W; x++) { let s = 0; for (let y = ya; y < yb; y++) s += img[y * W + x]; prof.push(s / (yb - ya)); }
    const thr = 0.5 * Math.max(...prof); const cs = []; let run = null;
    prof.forEach((p, x) => { if (p > thr) { run = run || { s: 0, w: 0 }; run.s += p * (x + 0.5); run.w += p; } else if (run) { cs.push(run.s / run.w); run = null; } });
    if (run) cs.push(run.s / run.w);
    const exp = 0.105 * W; const ratios = cs.slice(1).map((c, i) => (c - cs[i]) / exp);
    return { cs, ratios };
  }
  function readCode(img, ref) {
    const bits = [], on = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const [uc, vc] = cellC(c, r); let s = 0, n = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mmDist((x + 0.5) / W, (y + 0.5) / H, uc, vc) < DOT_MM * 0.9) { s += img[y * W + x]; n++; }
      bits.push(s / n > 0.5 * ref ? 1 : 0); on.push([uc * W, vc * H]);
    }
    return { bits, centres: on };
  }
  function hiddenContrast(off) { // genuine LEC codes are invisible when unpowered: compare off-frame luminance at 1-dots vs 0-dots
    let s1 = 0, n1 = 0, s0 = 0, n0 = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const [uc, vc] = cellC(c, r); const b = BRAND[r * COLS + c];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mmDist((x + 0.5) / W, (y + 0.5) / H, uc, vc) < DOT_MM * 0.9) { if (b) { s1 += off[y * W + x]; n1++; } else { s0 += off[y * W + x]; n0++; } }
    }
    const m1 = s1 / n1, m0 = s0 / n0; return (m1 - m0) / ((m1 + m0) / 2);
  }
  function measure(it, opt) {
    const f = frames(it); const sub = (a) => (opt.ambient === "subtract" ? a.map((v, i) => v - f.off[i]) : a);
    const p0 = panelStats(sub(f.on0)), pa = panelStats(sub(f.aged)), p45 = panelStats(sub(f.on45));
    const tk = ticks(sub(f.on0)); const cd = readCode(sub(f.on0), p0.med);
    return { p0, pa, ratio45: p45.mean / p0.mean, tk, code: cd, codeMatch: cd.bits.filter((b, i) => b === BRAND[i]).length, hidden: hiddenContrast(f.off) };
  }
  function inspect(it, opt) {
    const m = measure(it, opt); const defects = []; let loc = null, genuine = true;
    const put = (d, l) => { defects.push(d); if (!loc && l) loc = l; };
    if (m.p0.worstRel < SPEC.spot) put(`dark area (block at ${(100 * m.p0.worstRel).toFixed(0)} % of median)`, [m.p0.worst.cx, m.p0.worst.cy]);
    else if (m.p0.U < SPEC.U) put(`uneven (U = ${m.p0.U.toFixed(2)})`, [m.p0.worst.cx, m.p0.worst.cy]);
    if (opt.aged === "check" && (m.pa.U < SPEC.U || m.pa.worstRel < SPEC.spot)) put(`uneven after ageing (U = ${m.pa.U.toFixed(2)})`, [m.pa.worst.cx, m.pa.worst.cy]);
    if (opt.angle !== "skip" && m.ratio45 < (opt.angle === "strict" ? SPEC.strict45 : SPEC.lit45)) put(`45° brightness ${(100 * m.ratio45).toFixed(0)} % of 0°`, null);
    if (opt.geometry === "check") {
      const k = m.tk.ratios.findIndex((r) => Math.abs(r - 1) > SPEC.tick);
      if (m.tk.cs.length !== TICKS.length) put(`${m.tk.cs.length} ruler ticks found`, null);
      else if (k >= 0) put(`ruler spacing ${(100 * m.tk.ratios[k]).toFixed(0)} % between ticks ${k + 1} and ${k + 2}`, [(m.tk.cs[k] + m.tk.cs[k + 1]) / 2, H / 2]);
    }
    if (opt.code !== "skip") {
      const need = opt.code === "ninety" ? Math.ceil(0.9 * BRAND.length) : BRAND.length;
      if (m.codeMatch < need) { genuine = false; const bad = m.code.centres.filter((_, i) => m.code.bits[i] !== BRAND[i]); put(`code ${m.codeMatch}/${BRAND.length} dots match`, [bad.reduce((a, b) => a + b[0], 0) / bad.length, bad.reduce((a, b) => a + b[1], 0) / bad.length]); }
      else if (opt.code === "exact+hidden" && m.hidden > SPEC.codeVis) { genuine = false; put(`code visible with power off (contrast ${m.hidden.toFixed(2)})`, [(CODE_BOX[0] + CODE_BOX[2]) / 2, (CODE_BOX[1] + CODE_BOX[3]) / 2]); }
    }
    if (loc && opt.origin === "bottom") loc = [loc[0], H - loc[1]];
    return { verdict: defects.length ? "fail" : "pass", genuine, x: loc ? +loc[0].toFixed(1) : null, y: loc ? +loc[1].toFixed(1) : null, reasons: defects, m };
  }
  const VERSIONS = {
    "Inspection v1 (synthetic)": { ambient: "raw", aged: "skip", angle: "skip", geometry: "skip", code: "ninety", origin: "bottom" },
    "Inspection v2 (synthetic)": { ambient: "subtract", aged: "check", angle: "strict", geometry: "check", code: "exact", origin: "top" },
  };
  const runVersion = (opt) => Object.fromEntries(ITEMS.map((it) => [it.id, inspect(it, opt)]));

  // ---------- Scorer: any output {id: {verdict, genuine, x, y}} ----------
  const MARGIN = 2;
  function score(out) {
    const rows = ITEMS.map((it) => {
      const o = out[it.id] || {}, g = it.gold; const verdict = o.verdict === "fail" ? "fail" : o.verdict === "pass" ? "pass" : "missing";
      const isCopy = !g.genuine, isDefect = g.verdict === "fail" && g.genuine, isGood = g.verdict === "pass";
      const caught = verdict === "fail"; const copyFlag = o.genuine === false || o.genuine === "false";
      let locHit = null;
      if (g.box && caught) { const x = +o.x, y = +o.y; locHit = o.x != null && o.y != null && x >= g.box[0] - MARGIN && x <= g.box[2] + MARGIN && y >= g.box[1] - MARGIN && y <= g.box[3] + MARGIN; }
      const ok = verdict === g.verdict && (!isCopy || copyFlag) && (isCopy || !copyFlag) && locHit !== false;
      return { it, o, verdict, isCopy, isDefect, isGood, caught, copyFlag, locHit, ok };
    });
    const n = (f) => rows.filter(f).length;
    return { rows, ok: n((r) => r.ok), total: rows.length, defects: n((r) => r.isDefect), caught: n((r) => r.isDefect && r.caught), good: n((r) => r.isGood), goodRejected: n((r) => r.isGood && r.verdict !== "pass"),
      copies: n((r) => r.isCopy), copiesDetected: n((r) => r.isCopy && r.copyFlag), falseCopy: n((r) => !r.isCopy && r.copyFlag), copiesPassed: n((r) => r.isCopy && r.verdict === "pass"),
      located: n((r) => r.locHit !== null), locHits: n((r) => r.locHit === true) };
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let current = Object.keys(VERSIONS)[1], build = { ...VERSIONS["Inspection v1 (synthetic)"] }, pasted = null, sel = "P09";
  const strip = (out) => Object.fromEntries(Object.entries(out).map(([k, o]) => [k, { verdict: o.verdict, genuine: o.genuine, x: o.x, y: o.y }]));
  const outputs = () => (current === "__own" ? runVersion(build) : current === "__paste" ? pasted || {} : runVersion(VERSIONS[current]));
  function draw(canvas, img, vmax, box, pt) {
    const ctx = canvas && canvas.getContext && canvas.getContext("2d"); if (!ctx) return;
    const S = 3; canvas.width = W * S; canvas.height = H * S;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = Math.round(255 * Math.pow(Math.max(0, Math.min(1, img[y * W + x] / vmax)), 1 / 2.2)); ctx.fillStyle = `rgb(${g},${g},${Math.min(255, g + 18)})`; ctx.fillRect(x * S, y * S, S, S); }
    if (box) { ctx.strokeStyle = "#2fbf71"; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.strokeRect(box[0] * S, box[1] * S, (box[2] - box[0]) * S, (box[3] - box[1]) * S); ctx.setLineDash([]); }
    if (pt) { ctx.strokeStyle = "#ff4d4f"; ctx.lineWidth = 2; const [px, py] = [pt[0] * S, pt[1] * S]; ctx.beginPath(); ctx.moveTo(px - 7, py - 7); ctx.lineTo(px + 7, py + 7); ctx.moveTo(px + 7, py - 7); ctx.lineTo(px - 7, py + 7); ctx.stroke(); }
  }
  function render() {
    const out = outputs(), s = score(out); const v1 = Object.keys(VERSIONS)[0]; const base = current === v1 ? null : score(runVersion(VERSIONS[v1]));
    $("lnl-build").style.display = current === "__own" ? "" : "none"; $("lnl-paste").style.display = current === "__paste" ? "" : "none";
    $("lnl-tabs").innerHTML = Object.keys(VERSIONS).concat(["__own", "__paste"]).map((n) => `<button class="${n === current ? "on" : ""}" data-v="${esc(n)}">${n === "__own" ? "Build your own" : n === "__paste" ? "Paste an output" : esc(n)}</button>`).join("");
    const stat = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("lnl-stats").innerHTML = `<div class="grid2">` + stat("Defects caught", `${s.caught}/${s.defects}`, `Faulty genuine units marked fail · ${s.ok}/${s.total} items fully right`, s.caught < s.defects) +
      stat("Good units rejected", `${s.goodRejected}/${s.good}`, base ? `${base.rows.filter((b, i) => b.ok && !s.rows[i].ok).length} item(s) newly wrong vs v1` : "Compared with nothing: this is v1", s.goodRejected > 0) +
      stat("Copies detected", `${s.copiesDetected}/${s.copies}`, `${s.copiesPassed} copy passed as good · ${s.falseCopy} genuine card called a copy`, s.copiesDetected < s.copies || s.falseCopy > 0) +
      stat("Location accuracy", `${s.locHits}/${s.located}`, `Reported point inside the hand-marked box (±${MARGIN} px), counted on caught items that have a box`, s.locHits < s.located) + `</div>`;
    const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${esc(t)}</span>`;
    $("lnl-table").innerHTML = `<table><tr><th>Item</th><th>Hand-marked</th><th>This version</th><th>Location</th><th>Reasons given</th></tr>${s.rows.map((r) => {
      const g = r.it.gold; const reasons = (r.o.reasons || []).join("; ");
      return `<tr data-i="${r.it.id}" class="${r.it.id === sel ? "lnl-sel" : ""}"><td><b>${r.it.id}</b> ${esc(r.it.title)}<div class="note small">${r.it.tags.map(esc).join(", ")}</div></td>
        <td>${g.verdict}${g.genuine ? "" : ", copy"}</td><td>${pill(r.ok, r.verdict + (r.copyFlag ? ", copy" : ""))}${base && base.rows.find((b) => b.it.id === r.it.id).ok && !r.ok ? ' <span class="pill bad">newly wrong</span>' : ""}</td>
        <td>${r.locHit === null ? '<span class="note">n/a</span>' : pill(r.locHit, r.locHit ? "inside" : "outside")}</td><td class="small">${esc(reasons) || '<span class="note">none</span>'}</td></tr>`; }).join("")}</table>`;
    const it = ITEMS.find((x) => x.id === sel), f = frames(it), o = out[sel] || {}; const m = measure(it, REF);
    const vmax = Math.max(quant(f.on0, 0.995), 1); const pt = o.x != null && o.y != null ? [+o.x, +o.y] : null;
    const which = { on0: "Lit, reader flat (0°)", on45: "Lit, reader at 45°", aged: "Lit, after ageing run", off: "Power off (ambient only)" };
    Object.keys(which).forEach((k) => draw($("lnl-c-" + k), f[k], vmax, k === "on0" || k === "aged" ? it.gold.box : null, k === "on0" || k === "aged" ? pt : null));
    $("lnl-detail").innerHTML = `<div class="label">${esc(it.id)} · ${esc(it.title)}</div><div class="small">Hand-marked: <b>${it.gold.verdict}</b>${it.gold.genuine ? "" : " (copy)"}${it.gold.box ? `, defect box x ${it.gold.box[0]} to ${it.gold.box[2]}, y ${it.gold.box[1]} to ${it.gold.box[3]} (green, dashed)` : ", no box"}. This version: <b>${esc(o.verdict || "none")}</b>${pt ? ` at (${pt[0]}, ${pt[1]}) (red cross)` : ""}.</div>
      <div class="small mono" style="margin-top:6px">Reference measurements (off frame subtracted): U 0 h ${m.p0.U.toFixed(2)} · U aged ${m.pa.U.toFixed(2)} · darkest block ${(100 * m.p0.worstRel).toFixed(0)} % of median · 45°/0° ${(100 * m.ratio45).toFixed(0)} % · ruler spacing ${m.tk.ratios.map((r) => (100 * r).toFixed(0)).join(" ")} % · code ${m.codeMatch}/32 · off-frame code contrast ${m.hidden.toFixed(2)}</div>`;
    if (current !== "__paste") $("lnl-ta").value = JSON.stringify(strip(out), null, 1);
  }
  const refCheck = () => { const r = score(runVersion(REF)); return r.ok === r.total; };
  window.addEventListener("DOMContentLoaded", () => {
    $("lnl-build").innerHTML = Object.entries(OPTIONS).map(([k, opts]) => `<label class="small">${esc(OPT_LABEL[k])}<select data-o="${k}">${opts.map(([v, t]) => `<option value="${v}"${build[k] === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("");
    $("lnl-build").onchange = (e) => { const k = e.target.dataset && e.target.dataset.o; if (k) { build[k] = e.target.value; render(); } };
    $("lnl-tabs").onclick = (e) => { const b = e.target.closest && e.target.closest("button[data-v]"); if (b) { if (b.dataset.v === "__paste" && !pasted) { try { pasted = JSON.parse($("lnl-ta").value || "{}"); } catch (err) { pasted = {}; } } current = b.dataset.v; render(); } };
    $("lnl-table").onclick = (e) => { const tr = e.target.closest && e.target.closest("tr[data-i]"); if (tr) { sel = tr.dataset.i; render(); } };
    $("lnl-go").onclick = () => { try { pasted = JSON.parse($("lnl-ta").value); $("lnl-msg").textContent = ""; render(); } catch (err) { $("lnl-msg").textContent = "That is not valid JSON: " + err.message; } };
    $("lnl-check").textContent = refCheck() ? "The reference inspector reproduces all 13 hand-marked labels and boxes, so the set is solvable from the captures alone." : "Warning: the reference inspector disagrees with a hand-marked label.";
    render();
  });
  void { ITEMS, BRAND, REF, VERSIONS, frame, frames, measure, inspect, runVersion, score, panelStats, ticks, bright, W, H, LNOM, RHO, V_TH, V_SAT };
})();
