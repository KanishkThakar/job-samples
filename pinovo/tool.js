/* Surface cleanliness image test set (demo). Synthetic 64x64 "photos" of blasted steel (flat plate, weld seam, pipe,
   pitted plate) with residue painted in at known coverage, so the grade label is computed from what was drawn. Grader-
   fooling conditions are planted on purpose: harsh light, low light, wet surface, light and heavy flash rust. Two pixel
   graders (and any pasted grades) are scored per grade, per condition and per substrate, and the ready-to-coat call is
   checked against a chosen required grade. Grade cut-offs are synthetic stand-ins, not ISO 8501-1 wording.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const W = 64, N = W * W;
  const GRADES = ["Sa 1", "Sa 2", "Sa 2½", "Sa 3"];
  // Synthetic residue-area cut-offs (share of the image still covered by rust, mill scale or old paint).
  const CUT = [0.12, 0.02, 0.002];
  const gradeOf = (f) => (f >= CUT[0] ? 0 : f >= CUT[1] ? 1 : f >= CUT[2] ? 2 : 3);
  const CONDS = ["even light", "harsh light", "low light", "wet surface", "light flash rust", "heavy flash rust"];
  const SUBS = ["flat plate", "weld seam", "pipe", "pitted plate"];
  const PROFILES = ["fine", "medium", "coarse"];
  const RUST = ["none", "light", "heavy"];
  const RESIDUE = { rust: [118, 68, 40], "mill scale": [70, 74, 86], "old paint": [150, 58, 48] };

  // Smooth value noise on a coarse grid, bilinear-interpolated, values 0..1.
  function field(r, cell) {
    const g = Math.ceil(W / cell) + 2, v = Array.from({ length: g * g }, r), out = new Float32Array(N);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
      const a = v[y0 * g + x0], b = v[y0 * g + x0 + 1], c = v[(y0 + 1) * g + x0], d = v[(y0 + 1) * g + x0 + 1];
      out[y * W + x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
    return out;
  }

  // Draw one image. Returns RGB bytes plus the ground truth measured from the residue mask.
  function makeImage(spec) {
    const r = rng(spec.seed), px = new Float32Array(N * 3), mask = new Uint8Array(N);
    const amp = { fine: 7, medium: 13, coarse: 21 }[spec.profile], cell = { fine: 1.5, medium: 2.5, coarse: 4 }[spec.profile];
    const grain = field(r, cell);
    for (let i = 0; i < N; i++) { const v = amp * (0.55 * gauss(r) + 1.6 * (grain[i] - 0.5)); px[i * 3] = 146 + v; px[i * 3 + 1] = 149 + v; px[i * 3 + 2] = 156 + v; }
    const mul = (i, k) => { px[i * 3] *= k; px[i * 3 + 1] *= k; px[i * 3 + 2] *= k; };
    const dot = (cx, cy, rad, fn) => { for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(W - 1, Math.ceil(cy + rad)); y++) for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(W - 1, Math.ceil(cx + rad)); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) fn(y * W + x); };
    // Substrate geometry: clean but darker features that a grader can mistake for residue.
    if (spec.sub === "weld seam") {
      for (let y = 22; y < 42; y++) for (let x = 0; x < W; x++) { const d = Math.abs(y - 32) / 10; if (d < 1) mul(y * W + x, 1 - 0.28 * (1 - d) - 0.07 * Math.sin(x * 0.9 + y * 0.35)); }
      for (let k = 0; k < 7; k++) dot(W * r(), 32 + (r() < 0.5 ? -1 : 1) * (12 + 6 * r()), 1 + r() * 0.8, (i) => mul(i, 0.52));
    } else if (spec.sub === "pipe") {
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) mul(y * W + x, 0.6 + 0.55 * Math.sin(Math.PI * (x + 0.5) / W));
    } else if (spec.sub === "pitted plate") {
      for (let k = 0; k < 34; k++) dot(W * r(), W * r(), 0.9 + r() * 0.9, (i) => mul(i, 0.5));
    }
    // Residue blobs until the target coverage is reached.
    const kinds = Object.keys(RESIDUE), kind = kinds[Math.floor(r() * kinds.length)];
    const target = [0.15 + 0.15 * r(), 0.03 + 0.06 * r(), 0.004 + 0.011 * r(), 0][spec.grade];
    const radius = [[3, 7], [1.5, 4], [0.8, 1.8], [1, 1]][spec.grade];
    let covered = 0, guard = 0;
    while (covered / N < target && guard++ < 4000) {
      const rad = radius[0] + (radius[1] - radius[0]) * r();
      dot(4 + (W - 8) * r(), 4 + (W - 8) * r(), rad, (i) => { if (!mask[i]) { mask[i] = 1; covered++; } });
    }
    const col = RESIDUE[kind];
    for (let i = 0; i < N; i++) if (mask[i]) { const sub = px[i * 3] / 150, n = 6 * gauss(r); for (let c = 0; c < 3; c++) px[i * 3 + c] = col[c] * Math.min(1.05, sub) + n; }
    // Flash rust: a thin orange bloom over the clean steel, patchy.
    const rustLevel = spec.cond === "light flash rust" ? 1 : spec.cond === "heavy flash rust" ? 2 : 0;
    if (rustLevel) {
      const f = field(r, 9), base = rustLevel === 1 ? 0.15 : 0.4;
      for (let i = 0; i < N; i++) if (!mask[i]) { const a = base * (0.5 + f[i]); px[i * 3] += a * (196 - px[i * 3]); px[i * 3 + 1] += a * (118 - px[i * 3 + 1]); px[i * 3 + 2] += a * (62 - px[i * 3 + 2]); }
    }
    // Camera and light. Nothing here changes the ground truth.
    const cx = 16 + 32 * r(), cy = 16 + 32 * r(), tilt = r() * 2 * Math.PI;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, grad = ((x - 32) * Math.cos(tilt) + (y - 32) * Math.sin(tilt)) / 32;
      let k = 1 + 0.05 * grad, add = 0, noise = 2;
      if (spec.cond === "harsh light") { k = 1.45 + 0.25 * grad; add = 115 * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * 13 * 13)); }
      if (spec.cond === "low light") { k = 0.42 + 0.06 * grad; noise = 7; }
      if (spec.cond === "wet surface") {
        k = 0.72; const m = (px[i * 3] + px[i * 3 + 1] + px[i * 3 + 2]) / 3; for (let c = 0; c < 3; c++) px[i * 3 + c] = m + 1.5 * (px[i * 3 + c] - m);
        const s = (x + y + 7 * Math.sin(y / 5)) % 23; if (s < 1.6) add = 55;
      }
      const n = noise * gauss(r);
      for (let c = 0; c < 3; c++) px[i * 3 + c] = px[i * 3 + c] * k + add + n;
    }
    const rgb = new Uint8ClampedArray(N * 3); for (let i = 0; i < N * 3; i++) rgb[i] = Math.max(0, Math.min(255, Math.round(px[i])));
    const frac = covered / N;
    return { ...spec, kind, rgb, frac, gold: { grade: GRADES[gradeOf(frac)], rust: RUST[rustLevel] } };
  }

  // 4 target grades x 6 conditions x 2 = 48 images; substrate and profile rotate so every pairing appears.
  function buildSet() {
    const out = []; let n = 0;
    for (let rep = 0; rep < 2; rep++) for (let c = 0; c < CONDS.length; c++) for (let g = 0; g < 4; g++) {
      n++; out.push(makeImage({ id: "IMG-9" + String(n).padStart(2, "0"), grade: g, cond: CONDS[c], sub: SUBS[(g + c + 2 * rep) % 4], profile: PROFILES[(g + c + rep) % 3], seed: 9100 + n * 37 }));
    }
    return out;
  }

  // Grader v1: fixed brightness and redness thresholds on raw pixels.
  function graderV1(img) {
    let res = 0, red = 0, m = 0;
    for (let i = 0; i < N; i++) {
      const R = img.rgb[i * 3], G = img.rgb[i * 3 + 1], B = img.rgb[i * 3 + 2], L = 0.299 * R + 0.587 * G + 0.114 * B;
      if (L < 62 || (R - B > 38 && L < 135)) res++; else { red += R - B; m++; }
    }
    const rr = m ? red / m : 0;
    return { grade: GRADES[gradeOf(res / N)], rust: rr > 30 ? "heavy" : rr > 12 ? "light" : "none" };
  }
  // Grader v2: divides out the illumination (64-pixel blurred brightness map), then 3x3 smoothing before thresholds;
  // flash rust is judged on the red/blue ratio so it no longer depends on exposure.
  function graderV2(img) {
    const L = new Float32Array(N), Rr = new Float32Array(N), Bb = new Float32Array(N);
    for (let i = 0; i < N; i++) { Rr[i] = img.rgb[i * 3]; Bb[i] = img.rgb[i * 3 + 2]; L[i] = 0.299 * Rr[i] + 0.587 * img.rgb[i * 3 + 1] + 0.114 * Bb[i]; }
    const blur = (a, rad) => { const o = new Float32Array(N); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { let s = 0, k = 0; for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= W || xx >= W) continue; s += a[yy * W + xx]; k++; } o[y * W + x] = s / k; } return o; };
    const illum = blur(L, 8), Ls = blur(L, 1), Rs = blur(Rr, 1), Bs = blur(Bb, 1);
    let res = 0, ratio = 0, m = 0;
    for (let i = 0; i < N; i++) {
      const rel = Ls[i] / Math.max(8, illum[i]), rb = (Rs[i] + 4) / (Bs[i] + 4);
      if (rel < 0.62 || (rb > 1.55 && rel < 0.95)) res++; else { ratio += rb; m++; }
    }
    const q = m ? ratio / m : 1;
    return { grade: GRADES[gradeOf(res / N)], rust: q > 1.32 ? "heavy" : q > 1.1 ? "light" : "none" };
  }

  const ready = (o, req) => GRADES.indexOf(o.grade) >= req && o.rust !== "heavy";
  function score(set, out, req) {
    const rows = set.map((img) => { const p = out[img.id] || {}; const gOk = p.grade === img.gold.grade, gold = ready(img.gold, req), said = GRADES.includes(p.grade) ? ready(p, req) : null;
      return { img, p, gOk, rOk: p.rust === img.gold.rust, gold, said, dOk: said === gold, passBad: !gold && said === true, blockGood: gold && said === false }; });
    const by = (key) => { const t = {}; rows.forEach((r) => { const k = r.img[key]; t[k] = t[k] || { n: 0, g: 0, d: 0 }; t[k].n++; if (r.gOk) t[k].g++; if (r.dOk) t[k].d++; }); return t; };
    const conf = GRADES.map(() => GRADES.map(() => 0)); rows.forEach((r) => { const j = GRADES.indexOf(r.p.grade); if (j >= 0) conf[GRADES.indexOf(r.img.gold.grade)][j]++; });
    return { rows, conf, byCond: by("cond"), bySub: by("sub"), grade: rows.filter((r) => r.gOk).length, rust: rows.filter((r) => r.rOk).length, dec: rows.filter((r) => r.dOk).length, passBad: rows.filter((r) => r.passBad).length, blockGood: rows.filter((r) => r.blockGood).length };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function draw(canvas, img) { const c = canvas.getContext("2d"), d = c.createImageData(W, W); for (let i = 0; i < N; i++) { d.data[i * 4] = img.rgb[i * 3]; d.data[i * 4 + 1] = img.rgb[i * 3 + 1]; d.data[i * 4 + 2] = img.rgb[i * 3 + 2]; d.data[i * 4 + 3] = 255; } c.putImageData(d, 0, 0); }
  const thumb = (img, i, size) => `<canvas width="${W}" height="${W}" data-pnv="${i}" style="width:${size}px;height:${size}px;border-radius:6px;display:block"></canvas>`;

  let SET = null, RELEASES = null, current = "Grader v2 (synthetic)";
  function bars(t, field) { return Object.entries(t).map(([k, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span class="mono">${v[field]}/${v.n}</span></div><div class="bar"><span style="width:${pct(v[field], v.n)}%;background:${v[field] === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join(""); }
  function render() {
    const req = +document.getElementById("pnv-req").value, msg = document.getElementById("pnv-msg");
    let out; try { out = JSON.parse(document.getElementById("pnv-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(SET, out, req), n = SET.length;
    const fails = s.rows.filter((r) => !r.gOk || !r.dOk).sort((a, b) => b.passBad - a.passBad);
    const v1 = Object.keys(RELEASES)[0], b = current !== v1 ? score(SET, RELEASES[v1], req) : null;
    const vs = b ? `<div class="note" style="margin-top:6px">Against ${esc(v1)}: ${s.rows.filter((r, i) => r.gOk && !b.rows[i].gOk).length} grades fixed, ${s.rows.filter((r, i) => !r.gOk && b.rows[i].gOk).length} newly wrong.</div>` : "";
    document.getElementById("pnv-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Grade exactly right</div><div class="stat">${s.grade}/${n} <small>${pct(s.grade, n)}%</small></div><div class="note">Flash rust level right on ${s.rust}/${n}.</div>${vs}</div>
      <div class="card"><div class="label">Below spec, passed for coating</div><div class="stat" style="color:${s.passBad ? "var(--bad)" : "var(--good)"}">${s.passBad}</div><div class="note">Surface is under ${esc(GRADES[req])} or has heavy flash rust, and the grader says coat.</div></div>
      <div class="card"><div class="label">Good surface sent back</div><div class="stat">${s.blockGood}</div><div class="note">Meets ${esc(GRADES[req])}, but the grader asks for more blasting. Ready-to-coat call right on ${s.dec}/${n}.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Grade right, by condition</div>${bars(s.byCond, "g")}<div class="label" style="margin-top:12px">Ready-to-coat call right, by condition</div>${bars(s.byCond, "d")}</div>
      <div class="card"><div class="label">Grade right, by substrate</div>${bars(s.bySub, "g")}<div class="label" style="margin-top:12px">True grade (rows) vs graded (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${GRADES.map((g) => `<th>${g}</th>`).join("")}</tr>${GRADES.map((g, i) => `<tr><th>${g}</th>${s.conf[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? (j > i ? "background:var(--bad-soft)" : "background:var(--warn-soft)") : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div><div class="note">Red cells: graded cleaner than it is. Amber: graded dirtier.</div></div></div>
      <div class="label" style="margin-top:16px">${fails.length ? `Images this grader gets wrong (${fails.length})` : "Every image is graded right"}</div>
      <div class="row" style="flex-wrap:wrap;gap:10px;align-items:flex-start">${fails.map((r) => `<div class="case ${r.passBad ? "fail" : ""}" style="width:178px;margin:0">${thumb(r.img, SET.indexOf(r.img), 150)}<div class="meta" style="margin-top:6px">${esc(r.img.id)} · ${esc(r.img.cond)} · ${esc(r.img.sub)}</div><div class="small">true <b>${esc(r.img.gold.grade)}</b>${r.img.gold.rust !== "none" ? `, ${r.img.gold.rust} flash rust` : ""} · got <b>${esc(r.p.grade || "nothing")}</b>${r.p.rust && r.p.rust !== "none" ? `, ${esc(r.p.rust)} flash rust` : ""}</div>${r.passBad ? '<span class="pill bad">would be coated</span>' : r.blockGood ? '<span class="pill warn">needless re-blast</span>' : '<span class="pill info">grade off, call right</span>'}</div>`).join("")}</div>`;
    document.querySelectorAll("#pnv-out canvas[data-pnv]").forEach((cv) => draw(cv, SET[+cv.dataset.pnv]));
  }
  function tabs() {
    const names = Object.keys(RELEASES).concat(["Paste my own"]);
    document.getElementById("pnv-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#pnv-tabs button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("pnv-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(SET.map((i) => [i.id, { grade: "", rust: "" }])), null, 1); tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    SET = buildSet();
    RELEASES = { "Grader v1 (synthetic)": Object.fromEntries(SET.map((i) => [i.id, graderV1(i)])), "Grader v2 (synthetic)": Object.fromEntries(SET.map((i) => [i.id, graderV2(i)])) };
    document.getElementById("pnv-req").innerHTML = GRADES.slice(1).map((g, i) => `<option value="${i + 1}" ${i + 1 === 2 ? "selected" : ""}>${g}</option>`).join("");
    document.getElementById("pnv-set").innerHTML = `<div class="row" style="flex-wrap:wrap;gap:8px">${SET.map((img, i) => `<div style="width:84px">${thumb(img, i, 84)}<div class="note mono" style="font-size:11px">${esc(img.id)}<br>${esc(img.gold.grade)} · ${esc(img.cond)}<br>${esc(img.sub)}, ${esc(img.profile)}</div></div>`).join("")}</div>`;
    document.querySelectorAll("#pnv-set canvas[data-pnv]").forEach((cv) => draw(cv, SET[+cv.dataset.pnv]));
    document.getElementById("pnv-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("pnv-req").onchange = render;
    document.getElementById("pnv-go").onclick = render;
    document.getElementById("pnv-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(SET.map((i) => ({ id: i.id, condition: i.cond, substrate: i.sub, profile: i.profile, residue: i.kind, residue_share: +i.frac.toFixed(4), grade: i.gold.grade, flash_rust: i.gold.rust })), null, 1)], { type: "application/json" })); a.download = "pinovo-cleanliness-labels.json"; a.click(); };
    tabs(); render();
  });
})();
