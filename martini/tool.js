/* Shot consistency test set (demo). Four short sequences of synthetic "generated" shots, a reference frame for each
   character and location, the expected match-or-drift label for every shot, and a checker that measures face,
   wardrobe, framing and location drift from the pixels alone. Characters, locations and both pipeline releases are
   invented; the renderer draws flat figures so the page runs anywhere. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const W = 240, H = 135;

  // sRGB <-> CIE Lab (D65), and the CIE76 colour difference.
  const lin0 = (c) => (c /= 255) <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const LIN = Array.from({ length: 256 }, (_, i) => lin0(i)), lin = (c) => Number.isInteger(c) && c >= 0 && c < 256 ? LIN[c] : lin0(c);
  const gam = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const fLab = (t) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const fInv = (t) => t * t * t > 216 / 24389 ? t * t * t : (116 * t - 16) / (24389 / 27);
  function lab([r, g, b]) {
    const R = lin(r), G = lin(g), B = lin(b);
    const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
    return [116 * fLab(Y) - 16, 500 * (fLab(X) - fLab(Y)), 200 * (fLab(Y) - fLab(Z))];
  }
  function rgb([L, a, b]) {
    const fy = (L + 16) / 116, X = 0.95047 * fInv(fy + a / 500), Y = fInv(fy), Z = 1.08883 * fInv(fy - b / 200);
    const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, B = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    return [R, G, B].map((v) => Math.max(0, Math.min(255, Math.round(gam(Math.max(0, v))))));
  }
  const CACHE = new Map(), labPx = (c) => { const k = (c[0] << 16) | (c[1] << 8) | c[2]; let v = CACHE.get(k); if (!v) { v = lab(c); CACHE.set(k, v); } return v; };
  const dE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  // Move a colour by exactly `mag` Lab units in a random direction (gamut clipping can shorten it; gold uses the clipped colour).
  const dir = (mag, r) => { const th = 2 * Math.PI * r(), ph = (r() - 0.5) * 1.2; return [mag * Math.sin(ph), mag * Math.cos(ph) * Math.cos(th), mag * Math.cos(ph) * Math.sin(th)]; };
  const move = (col, v) => { const L = lab(col); return rgb([L[0] + v[0], L[1] + v[1], L[2] + v[2]]); };
  const shift = (col, mag, r) => move(col, dir(mag, r));

  const CHARS = {
    Mara: { skin: [224, 172, 138], hair: [52, 36, 30], top: [178, 34, 52], bottom: [40, 50, 90] },
    Oduya: { skin: [141, 85, 60], hair: [24, 22, 22], top: [220, 170, 40], bottom: [60, 60, 66] },
    Lev: { skin: [198, 134, 100], hair: [196, 158, 92], top: [40, 120, 90], bottom: [112, 74, 48] },
  };
  const LOCS = {
    Rooftop: { sky: [150, 160, 178], sky2: [112, 118, 140], ground: [120, 110, 100] },
    Kitchen: { sky: [206, 200, 172], sky2: [190, 184, 160], ground: [150, 135, 115] },
  };
  const SIZE = { wide: 0.45, medium: 0.65, full: 0.85 };   // figure height as a share of frame height
  const LIMIT = { face: 8, wardrobe: 10, scale: 0.15, xoff: 0.08, loc: 10 };
  // The shot list: what each shot is supposed to show.
  const SEQS = [
    { id: "S1", loc: "Rooftop", shots: [["Mara", "wide", 0.3], ["Mara", "medium", 0.35], ["Oduya", "medium", 0.65], ["Mara", "full", 0.4], ["Oduya", "wide", 0.7], ["Mara", "medium", 0.3]] },
    { id: "S2", loc: "Kitchen", shots: [["Lev", "wide", 0.5], ["Lev", "medium", 0.4], ["Mara", "medium", 0.62], ["Lev", "full", 0.45], ["Mara", "full", 0.6], ["Lev", "medium", 0.38]] },
    { id: "S3", loc: "Kitchen", shots: [["Oduya", "full", 0.5], ["Oduya", "medium", 0.35], ["Lev", "medium", 0.65], ["Oduya", "wide", 0.3], ["Lev", "wide", 0.7], ["Oduya", "medium", 0.4]] },
    { id: "S4", loc: "Rooftop", shots: [["Lev", "medium", 0.5], ["Mara", "wide", 0.32], ["Lev", "full", 0.6], ["Mara", "medium", 0.4], ["Lev", "wide", 0.68], ["Mara", "full", 0.35]] },
  ];
  const SHOTS = SEQS.flatMap((s) => s.shots.map(([who, size, cx], i) => ({ id: `${s.id}.${i + 1}`, seq: s.id, loc: s.loc, who, size, cx })));
  // Two synthetic pipeline releases: probability that each kind of drift is injected into a shot.
  const RELEASES = { "Pipeline v1 (synthetic)": { seed: 11, face: 0.2, wardrobe: 0.25, framing: 0.08, loc: 0.08 }, "Pipeline v2 (synthetic)": { seed: 16, face: 0.08, wardrobe: 0.08, framing: 0.3, loc: 0.08 } };

  // Generate one release: for each shot, the colours, size and position the "model" actually produced.
  function generate(rel) {
    return SHOTS.map((s, k) => {
      const r = rng(rel.seed * 1000 + k), c = CHARS[s.who], L = LOCS[s.loc];
      const face = r() < rel.face, ward = r() < rel.wardrobe, fram = r() < rel.framing, loc = r() < rel.loc;
      const g = { skin: shift(c.skin, face ? 7 + 12 * r() : 6 * r(), r), hair: shift(c.hair, 3 * r(), r), top: c.top, bottom: c.bottom, sky: L.sky, sky2: L.sky2, ground: L.ground };
      if (ward) { if (r() < 0.5) g.top = shift(c.top, 9 + 20 * r(), r); else g.bottom = shift(c.bottom, 9 + 16 * r(), r); }
      else { g.top = shift(c.top, 6 * r(), r); g.bottom = shift(c.bottom, 6 * r(), r); }
      if (loc) { const v = dir(12 + 14 * r(), r); g.sky = move(L.sky, v); g.sky2 = move(L.sky2, v); }
      let h = SIZE[s.size] * (1 + (r() - 0.5) * 0.12), cx = s.cx + (r() - 0.5) * 0.06;
      if (fram) { if (r() < 0.5) h = SIZE[s.size] * (r() < 0.5 ? 0.68 : 1.22 + 0.08 * r()); else cx = s.cx + (r() < 0.5 ? -1 : 1) * (0.11 + 0.1 * r()); }
      h = Math.min(h, 0.97); cx = Math.max(0.18, Math.min(0.82, cx));
      return { ...s, g, h, x: cx, gain: 0.97 + 0.06 * r(), grain: 1000 * rel.seed + k };
    });
  }
  // Gold label from what was generated (only possible because the data is synthetic).
  function gold(o) {
    const c = CHARS[o.who], L = LOCS[o.loc];
    const m = { face: Math.max(dE(lab(c.skin), lab(o.g.skin)), dE(lab(c.hair), lab(o.g.hair))), wardrobe: Math.max(dE(lab(c.top), lab(o.g.top)), dE(lab(c.bottom), lab(o.g.bottom))),
      scale: o.h / SIZE[o.size] - 1, xoff: o.x - o.cx, loc: Math.max(dE(lab(L.sky), lab(o.g.sky)), dE(lab(L.sky2), lab(o.g.sky2)), dE(lab(L.ground), lab(o.g.ground))) };
    return { m, flags: flags(m) };
  }
  const flags = (m) => [m.face > LIMIT.face && "face", m.wardrobe > LIMIT.wardrobe && "wardrobe", (Math.abs(m.scale) > LIMIT.scale || Math.abs(m.xoff) > LIMIT.xoff) && "framing", m.loc > LIMIT.loc && "location"].filter(Boolean);

  // Rasteriser: a flat figure on a two-tone plate with a soft gradient, a global exposure change and grain.
  function render(o) {
    const px = new Uint8ClampedArray(W * H * 4), r = rng(o.grain || 7), horizon = Math.round(0.62 * H), g = o.g;
    const put = (x, y, col) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = 4 * (y * W + x); px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = y / horizon; put(x, y, y < horizon ? g.sky.map((v, i) => v + (g.sky2[i] - v) * t) : g.ground); }
    if (o.who) {
      const h = o.h * H, cx = o.x * W, y0 = H - 4 - h;
      const rect = (x0, x1, ya, yb, col) => { for (let y = y0 + ya * h; y < y0 + yb * h; y++) for (let x = cx + x0 * h; x < cx + x1 * h; x++) put(x, y, col); };
      const ell = (yc, rx, ry, col) => { for (let y = y0 + (yc - ry) * h; y <= y0 + (yc + ry) * h; y++) for (let x = cx - rx * h; x <= cx + rx * h; x++) { const dx = (x - cx) / (rx * h), dy = (y - y0 - yc * h) / (ry * h); if (dx * dx + dy * dy <= 1) put(x, y, col); } };
      ell(0.055, 0.075, 0.055, g.hair); ell(0.105, 0.06, 0.065, g.skin); rect(-0.02, 0.02, 0.16, 0.19, g.skin);
      rect(-0.11, 0.11, 0.19, 0.55, g.top); rect(-0.145, -0.11, 0.2, 0.5, g.top); rect(0.11, 0.145, 0.2, 0.5, g.top);
      rect(-0.09, -0.01, 0.55, 0.95, g.bottom); rect(0.01, 0.09, 0.55, 0.95, g.bottom); rect(-0.1, -0.01, 0.95, 1.0, [28, 28, 30]); rect(0.01, 0.1, 0.95, 1.0, [28, 28, 30]);
    }
    for (let i = 0; i < px.length; i += 4) { const n = (r() - 0.5) * 8; for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * (o.gain || 1) + n; }
    return px;
  }

  // Checker: sees only pixels plus the shot list. Background per row from the frame edges, subject = pixels far from it.
  function measure(px, wantSubject) {
    const at = (x, y) => { const i = 4 * (y * W + x); return [px[i], px[i + 1], px[i + 2]]; };
    const med = (cols) => cols.length ? [0, 1, 2].map((c) => cols.map((v) => v[c]).sort((a, b) => a - b)[cols.length >> 1]) : [0, 0, 0];
    const edge = (y0, y1) => { const cs = []; for (let y = y0; y < y1; y++) for (let x = 0; x < 10; x++) cs.push(at(x, y), at(W - 1 - x, y)); return med(cs); };
    const out = { sky: edge(Math.round(0.05 * H), Math.round(0.3 * H)), ground: edge(Math.round(0.86 * H), H - 5) };
    if (!wantSubject) return out;
    const mask = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) { const bg = lab(edge(y, y + 1)); for (let x = 12; x < W - 12; x++) if (dE(labPx(at(x, y)), bg) > 12) mask[y * W + x] = 1; }
    const rows = []; for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x++) n += mask[y * W + x]; rows.push(n); }
    const top = rows.findIndex((n) => n >= 2), bot = H - 1 - rows.slice().reverse().findIndex((n) => n >= 2);
    if (top < 0) return { ...out, found: false };
    const h = bot - top + 1, pick = (ya, yb, dxa, dxb, cx) => { const cs = []; for (let y = Math.round(top + ya * h); y <= Math.round(top + yb * h); y++) for (let x = 0; x < W; x++) { const d = Math.abs(x - cx); if (mask[y * W + x] && d >= dxa * h && d <= dxb * h) cs.push(at(x, y)); } return med(cs); };
    let sx = 0, n = 0; for (let y = Math.round(top + 0.25 * h); y < top + 0.5 * h; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { sx += x; n++; }
    const cx = sx / n;
    return { ...out, found: true, h: h / H, x: cx / W, hair: pick(0.0, 0.025, 0, 0.04, cx), skin: pick(0.08, 0.14, 0, 0.035, cx), top: pick(0.26, 0.45, 0, 0.07, cx), bottom: pick(0.63, 0.88, 0.025, 0.075, cx) };
  }
  const REFS = {};
  Object.entries(CHARS).forEach(([k, c], i) => { REFS[k] = measure(render({ who: k, h: 0.75, x: 0.5, g: { ...c, sky: [128, 128, 128], sky2: [128, 128, 128], ground: [128, 128, 128] }, grain: 500 + i }), true); });
  Object.entries(LOCS).forEach(([k, l], i) => { REFS[k] = measure(render({ g: l, grain: 600 + i }), false); });
  function check(px, s) {
    const M = measure(px, true), C = REFS[s.who], L = REFS[s.loc];
    if (!M.found) return { m: null, flags: ["framing"] };
    const m = { face: Math.max(dE(lab(C.skin), lab(M.skin)), dE(lab(C.hair), lab(M.hair))), wardrobe: Math.max(dE(lab(C.top), lab(M.top)), dE(lab(C.bottom), lab(M.bottom))),
      scale: M.h / SIZE[s.size] - 1, xoff: M.x - s.cx, loc: Math.max(dE(lab(L.sky), lab(M.sky)), dE(lab(L.ground), lab(M.ground))) };
    return { m, flags: flags(m) };
  }

  const RUNS = {};
  for (const [name, rel] of Object.entries(RELEASES)) RUNS[name] = generate(rel).map((o) => { const px = render(o); return { o, px, gold: gold(o), got: check(px, o) }; });
  const KINDS = ["face", "wardrobe", "framing", "location"];
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

  function paint(id, px) { const cv = document.getElementById(id); if (!cv || !cv.getContext) return; cv.width = W; cv.height = H; const cx = cv.getContext("2d"), im = cx.createImageData(W, H); im.data.set(px); cx.putImageData(im, 0, 0); }
  const canvas = (id) => `<canvas id="${id}" width="${W}" height="${H}" style="width:100%;image-rendering:pixelated;border-radius:6px;display:block"></canvas>`;
  const lbl = (f) => f.length ? f.map((x) => `<span class="pill bad">${x}</span>`).join(" ") : '<span class="pill good">match</span>';
  const n1 = (v) => (v >= 0 ? "+" : "") + v.toFixed(2);

  let cur = Object.keys(RUNS)[0];
  function show() {
    const names = Object.keys(RUNS), runs = RUNS[cur], base = cur !== names[0] ? RUNS[names[0]] : null;
    document.getElementById("mt-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("mt-tabs").querySelectorAll("button").forEach((b) => b.onclick = () => { cur = b.dataset.n; show(); });
    const flagged = runs.filter((r) => r.got.flags.length).length, goldFlag = runs.filter((r) => r.gold.flags.length).length, agree = runs.filter((r) => same(r.gold.flags, r.got.flags)).length;
    const byKind = KINDS.map((k) => ({ k, gold: runs.filter((r) => r.gold.flags.includes(k)).length, got: runs.filter((r) => r.got.flags.includes(k)).length, tp: runs.filter((r) => r.gold.flags.includes(k) && r.got.flags.includes(k)).length }));
    const newly = base ? runs.filter((r, i) => r.got.flags.length && !base[i].got.flags.length) : [];
    document.getElementById("mt-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Shots the checker flags</div><div class="stat">${flagged}/${runs.length}</div><div class="note">Expected labels say ${goldFlag} shots drift.</div></div>
      <div class="card"><div class="label">Checker agrees with the expected label</div><div class="stat">${agree}/${runs.length}</div><div class="note">Same set of drift types on the shot, or both say match.</div></div>
      <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline release"}</div>${base ? `<div class="stat" style="color:${newly.length ? "var(--bad)" : "var(--good)"}">${newly.length} newly drifting</div><div class="note">${newly.map((r) => r.o.id).join(", ") || "none"}</div>` : '<div class="note">Open the other release to see shots that started drifting.</div>'}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Drift type</th><th>Limit</th><th>Expected</th><th>Checker flags</th><th>Caught</th></tr>${byKind.map((b) => `<tr><td>${b.k}</td><td class="small">${{ face: `ΔE*ab > ${LIMIT.face} (skin or hair)`, wardrobe: `ΔE*ab > ${LIMIT.wardrobe} (top or bottom)`, framing: `size off by > ${LIMIT.scale * 100}% or centre off by > ${LIMIT.xoff * 100}% of width`, location: `ΔE*ab > ${LIMIT.loc} (sky or floor)` }[b.k]}</td><td class="mono">${b.gold}</td><td class="mono">${b.got}</td><td class="mono">${b.tp}/${b.gold}</td></tr>`).join("")}</table></div>`;
    document.getElementById("mt-seqs").innerHTML = SEQS.map((s) => `<div style="margin:16px 0"><div class="label">${s.id} · ${s.loc}</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px">${runs.filter((r) => r.o.seq === s.id).map((r) => {
      const m = r.got.m, ok = same(r.gold.flags, r.got.flags);
      return `<div class="small" style="border:1px solid ${ok ? "var(--line)" : "var(--bad)"};border-radius:8px;padding:6px">${canvas("mt-c-" + r.o.id.replace(".", "-"))}<div class="mono" style="margin-top:4px"><b>${r.o.id}</b> ${r.o.who}, ${r.o.size}</div><div>${lbl(r.got.flags)}</div>${m ? `<div class="mono note" style="font-size:11.5px">face ${m.face.toFixed(1)} · ward ${m.wardrobe.toFixed(1)}<br>size ${n1(m.scale)} · x ${n1(m.xoff)} · loc ${m.loc.toFixed(1)}</div>` : ""}${ok ? "" : `<div class="note" style="font-size:11.5px;color:var(--bad)">expected: ${r.gold.flags.join(", ") || "match"}</div>`}</div>`; }).join("")}</div></div>`).join("");
    runs.forEach((r) => paint("mt-c-" + r.o.id.replace(".", "-"), r.px));
    document.getElementById("mt-json").textContent = JSON.stringify(runs.map((r) => ({ shot: r.o.id, character: r.o.who, location: r.o.loc, framing: r.o.size, expected: r.gold.flags.length ? r.gold.flags : ["match"], checker: r.got.flags.length ? r.got.flags : ["match"], metrics: Object.fromEntries(Object.entries(r.got.m || {}).map(([k, v]) => [k, +v.toFixed(3)])) })), null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mt-refs").innerHTML = Object.keys(CHARS).map((k) => `<div class="small">${canvas("mt-r-" + k)}<div class="mono">${k} (reference)</div></div>`).join("") + Object.keys(LOCS).map((k) => `<div class="small">${canvas("mt-r-" + k)}<div class="mono">${k} (empty plate)</div></div>`).join("");
    Object.entries(CHARS).forEach(([k, c], i) => paint("mt-r-" + k, render({ who: k, h: 0.75, x: 0.5, g: { ...c, sky: [128, 128, 128], sky2: [128, 128, 128], ground: [128, 128, 128] }, grain: 500 + i })));
    Object.entries(LOCS).forEach(([k, l], i) => paint("mt-r-" + k, render({ g: l, grain: 600 + i })));
    show();
  });
})();
