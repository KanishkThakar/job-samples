/* Grinding region vision test set (demo). Small synthetic grayscale casting images (two known part types, two new
   ones) under clean, dusty and glare conditions, with the correct regions to grind (flash and gate stubs) for each.
   Two simple detectors run on the pixels, and the report shows how much each release drops from known parts to new
   ones and how much good metal it would grind. Parts, images and detectors are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const W = 64, H = 40, inR = (x, y, x0, x1, y0, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy);
  const PARTS = {
    "Bracket A": { known: true, flashLevel: 0.78, body: (x, y) => inR(x, y, 10, 50, 24, 32) || inR(x, y, 10, 20, 8, 32),
      grind: (x, y) => inR(x, y, 24, 44, 22, 23) || inR(x, y, 51, 53, 27, 29) },
    "Housing B": { known: true, flashLevel: 0.78, body: (x, y) => inR(x, y, 14, 48, 10, 30),
      grind: (x, y) => inR(x, y, 12, 13, 14, 26) || inR(x, y, 20, 40, 31, 32) || inR(x, y, 30, 32, 7, 9) },
    "Flange C": { known: false, flashLevel: 0.69, body: (x, y) => { const d = dist(x, y, 32, 20); return d <= 14 && d >= 5; },
      grind: (x, y) => { const d = dist(x, y, 32, 20), a = (Math.atan2(y - 20, x - 32) * 180) / Math.PI; return (d > 14 && d <= 16 && a >= -60 && a <= 30) || inR(x, y, 15, 17, 19, 21); } },
    "Manifold D": { known: false, flashLevel: 0.69, body: (x, y) => inR(x, y, 8, 56, 10, 17) || inR(x, y, 27, 37, 17, 34),
      grind: (x, y) => inR(x, y, 27, 37, 35, 36) || inR(x, y, 6, 7, 10, 17) || inR(x, y, 44, 46, 7, 9) },
  };
  const CONDS = ["clean", "dust", "glare"];

  // ---- Render the synthetic images ----
  const IMAGES = [];
  Object.entries(PARTS).forEach(([name, P], pi) => CONDS.forEach((cond, ci) => {
    const r = rng(1000 + pi * 10 + ci), v = new Float32Array(W * H), gold = new Uint8Array(W * H), body = new Uint8Array(W * H);
    const gx = 22 + 20 * r(), gy = 14 + 12 * r();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; body[i] = P.body(x, y) ? 1 : 0; gold[i] = !body[i] && P.grind(x, y) ? 1 : 0;
      let p = gold[i] ? P.flashLevel : body[i] ? 0.55 : 0.12; p += gauss(r) * 0.045;
      if (cond === "dust") { p = 0.5 + (p - 0.5) * 0.85; if (r() < 0.06) p += 0.3; }
      if (cond === "glare") p += 0.38 * Math.exp(-((x - gx) ** 2 + (y - gy) ** 2) / (2 * 36));
      v[i] = Math.max(0, Math.min(1, p));
    }
    IMAGES.push({ id: `${name} · ${cond}`, part: name, known: P.known, cond, v, gold, body });
  }));
  const templates = Object.entries(PARTS).filter(([, P]) => P.known).map(([name, P]) => { const m = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = P.body(x, y) ? 1 : 0; return { name, m }; });

  // ---- Two detectors ----
  const RELEASES = [
    { name: "Release 1 · brightness threshold", note: "Marks any pixel brighter than 0.70.", run: (im) => ({ pred: Uint8Array.from(im.v, (p) => (p > 0.7 ? 1 : 0)) }) },
    { name: "Release 2 · local contrast + part template", note: "Matches the closest known part outline, then marks bright, locally contrasting pixels in a 3-pixel band outside it and drops isolated pixels.",
      run: (im) => {
        const est = Uint8Array.from(im.v, (p) => (p > 0.35 ? 1 : 0));
        const tpl = templates.map((t) => { let a = 0, b = 0; for (let i = 0; i < W * H; i++) { if (t.m[i] && est[i]) a++; if (t.m[i] || est[i]) b++; } return { ...t, iou: a / b }; }).sort((p, q) => q.iou - p.iou)[0];
        const band = new Uint8Array(W * H), raw = new Uint8Array(W * H), pred = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (tpl.m[i]) continue; for (let dy = -3; dy <= 3 && !band[i]; dy++) for (let dx = -3; dx <= 3; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && X < W && Y >= 0 && Y < H && tpl.m[Y * W + X]) { band[i] = 1; break; } } }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!band[i] || im.v[i] <= 0.65) continue; let s = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && X < W && Y >= 0 && Y < H) { s += im.v[Y * W + X]; n++; } } if (im.v[i] - s / n > 0.08) raw[i] = 1; }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!raw[i]) continue; let k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if ((dx || dy) && X >= 0 && X < W && Y >= 0 && Y < H && raw[Y * W + X]) k++; } if (k >= 2) pred[i] = 1; }
        return { pred, tpl: tpl.name };
      } },
  ];
  function metrics(im, pred) { let tp = 0, fp = 0, fn = 0, good = 0; for (let i = 0; i < W * H; i++) { if (pred[i] && im.gold[i]) tp++; else if (pred[i]) { fp++; if (im.body[i]) good++; } else if (im.gold[i]) fn++; } return { tp, fp, fn, good, iou: tp / (tp + fp + fn || 1), recall: tp / (tp + fn || 1) }; }
  const RES = RELEASES.map((R) => IMAGES.map((im) => { const o = R.run(im); return { ...metrics(im, o.pred), pred: o.pred, tpl: o.tpl }; }));
  const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

  // ---- Drawing ----
  function panel(im, pred, title) {
    const c = 6; let s = `<svg viewBox="0 0 ${W * c} ${H * c + 18}" width="100%" role="img" aria-label="${esc(title)}"><text x="0" y="12" font-size="12" fill="#17181c">${esc(title)}</text>`;
    const fillAt = (i) => {
      if (pred) { if (pred[i] && im.gold[i]) return "#1f9d5c"; if (pred[i]) return im.body[i] ? "#d4271c" : "#f08a7e"; if (im.gold[i]) return "#e3a21a"; }
      else if (im.gold[i]) return "#1f9d5c";
      const g = Math.round((Math.round(im.v[i] * 7) / 7) * 255); return `rgb(${g},${g},${g})`; // 8 gray levels, so runs can merge
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; ) {
      const f = fillAt(y * W + x); let n = 1; while (x + n < W && fillAt(y * W + x + n) === f) n++;
      s += `<rect x="${x * c}" y="${y * c + 18}" width="${n * c}" height="${c}" fill="${f}"/>`; x += n;
    }
    return s + "</svg>";
  }
  const pc = (x) => (100 * x).toFixed(0) + "%";

  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("pv-img");
    sel.innerHTML = IMAGES.map((im, i) => `<option value="${i}">${esc(im.id)} (${im.known ? "known part" : "new part"})</option>`).join(""); sel.value = "0";
    const sum = RELEASES.map((R, ri) => { const k = RES[ri].filter((_, i) => IMAGES[i].known), n = RES[ri].filter((_, i) => !IMAGES[i].known); return { R, kI: mean(k.map((x) => x.iou)), nI: mean(n.map((x) => x.iou)), kG: k.reduce((s, x) => s + x.good, 0), nG: n.reduce((s, x) => s + x.good, 0) }; });
    document.getElementById("pv-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Release</th><th>Mean IoU, known parts</th><th>Mean IoU, new parts</th><th>Drop</th><th>Good-metal pixels marked, known / new</th></tr>${sum.map((s) => `<tr><td>${esc(s.R.name)}<div class="note small">${esc(s.R.note)}</div></td><td class="mono">${s.kI.toFixed(2)}</td><td class="mono">${s.nI.toFixed(2)}</td><td><span class="pill ${s.kI - s.nI > 0.2 ? "bad" : "warn"}">−${(s.kI - s.nI).toFixed(2)} (${pc(1 - s.nI / s.kI)} lower)</span></td><td class="mono">${s.kG} / ${s.nG}</td></tr>`).join("")}</table></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Mean IoU by condition</th>${CONDS.map((c) => `<th>${c}, known</th><th>${c}, new</th>`).join("")}</tr>${RELEASES.map((R, ri) => `<tr><td>${esc(R.name.split(" · ")[0])}</td>${CONDS.map((c) => [true, false].map((kn) => { const xs = RES[ri].filter((_, i) => IMAGES[i].cond === c && IMAGES[i].known === kn).map((x) => x.iou); const m = mean(xs); return `<td class="mono" style="background:${m < 0.4 ? "var(--bad-soft)" : m < 0.7 ? "var(--warn-soft)" : "var(--good-soft)"}">${m.toFixed(2)}</td>`; }).join("")).join("")}</tr>`).join("")}</table></div>`;
    const render = () => {
      const i = +sel.value || 0, im = IMAGES[i];
      document.getElementById("pv-view").innerHTML = `<div class="grid3">${[panel(im, null, "Image · correct regions in green"), ...RELEASES.map((R, ri) => panel(im, RES[ri][i].pred, R.name.split(" · ")[0]))].map((p) => `<div>${p}</div>`).join("")}</div>
        <div class="row small" style="gap:14px;margin-top:6px"><span><span class="pv-k" style="background:#1f9d5c"></span> correct, found</span><span><span class="pv-k" style="background:#e3a21a"></span> missed</span><span><span class="pv-k" style="background:#d4271c"></span> marked on good metal</span><span><span class="pv-k" style="background:#f08a7e"></span> marked on background</span></div>
        <div class="tablewrap" style="margin-top:10px"><table><tr><th>This image</th><th>IoU</th><th>Recall</th><th>Missed pixels</th><th>Good-metal pixels marked</th><th>Template used</th></tr>${RELEASES.map((R, ri) => { const m = RES[ri][i]; return `<tr><td>${esc(R.name.split(" · ")[0])}</td><td class="mono">${m.iou.toFixed(2)}</td><td class="mono">${pc(m.recall)}</td><td class="mono">${m.fn}</td><td class="mono">${m.good}</td><td class="small">${m.tpl ? esc(m.tpl) + (m.tpl !== im.part ? ' <span class="pill bad">wrong part</span>' : "") : "–"}</td></tr>`; }).join("")}</table></div>`;
    };
    sel.onchange = render; render();
  });
})();
