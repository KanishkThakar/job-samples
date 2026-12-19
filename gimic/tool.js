/* Inspection image test set (demo). Thirty-six synthetic camera images of the machined face of an invented gear blank,
   drawn in code: 12 in the conditions a model was trained on and 24 with traps planted on purpose (lamp replaced,
   defect at the frame edge, a new shot-blasted variant, dust fibres and water drops, motion blur, defects just inside
   and just outside tolerance). Every image carries a gold pass / fail verdict and the box of each defect, computed from
   what was drawn. Two simple model versions inspect every image; each is scored on false rejects, missed defects and
   defect location, split into training conditions and new conditions. Parts, limits and models are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const N = 96, MM = 0.05; // 96 x 96 px frame, 0.05 mm per pixel (4.8 mm field of view)
  // Invented customer quality criteria for part 9-4120 (gear blank, machined face).
  const CRIT = { scratch: 1.0, pit: 0.30 }; // max acceptable scratch length (mm) and pit diameter (mm)

  // ---------- the test set ----------
  const S = (x0, y0, x1, y1, depth = 0.4) => ({ kind: "scratch", x0, y0, x1, y1, depth });
  const P = (x, y, r, depth = 0.5) => ({ kind: "pit", x, y, r, depth });
  const F = (x, y, len, ang, depth = 0.2) => ({ kind: "fibre", x, y, len, ang, depth });
  const W = (x, y, r) => ({ kind: "water", x, y, r });
  const IM = [
    // training conditions: lamp A, turned variant, centred, no blur
    { id: "G01", trap: "training", items: [] },
    { id: "G02", trap: "training", items: [] },
    { id: "G03", trap: "training", items: [S(40, 44, 48, 47)], note: "short scratch, acceptable" },
    { id: "G04", trap: "training", items: [P(52, 40, 2)], note: "small pit, acceptable" },
    { id: "G05", trap: "training", items: [] },
    { id: "G06", trap: "training", items: [S(44, 70, 52, 66, 0.35)], note: "short scratch, acceptable" },
    { id: "G07", trap: "training", items: [S(28, 30, 60, 52)] },
    { id: "G08", trap: "training", items: [S(50, 20, 56, 62)] },
    { id: "G09", trap: "training", items: [P(46, 50, 4.5)] },
    { id: "G10", trap: "training", items: [P(30, 64, 5)] },
    { id: "G11", trap: "training", items: [S(24, 70, 70, 74, 0.35)] },
    { id: "G12", trap: "training", items: [P(62, 34, 4), S(30, 40, 33, 44)] },
    // lamp replaced: dimmer, uneven light
    { id: "G13", trap: "lamp replaced", lamp: "B", items: [] },
    { id: "G14", trap: "lamp replaced", lamp: "B", items: [S(42, 40, 49, 44)], note: "short scratch, acceptable" },
    { id: "G15", trap: "lamp replaced", lamp: "B", items: [S(20, 30, 50, 60, 0.25)], note: "faint long scratch" },
    { id: "G16", trap: "lamp replaced", lamp: "B", items: [P(20, 50, 4, 0.38)], note: "shallow pit on the dim side" },
    // defect at the frame edge
    { id: "G17", trap: "frame edge", items: [S(3, 20, 4, 60)], note: "scratch along the left edge" },
    { id: "G18", trap: "frame edge", items: [P(91, 90, 3.8)], note: "pit in a corner" },
    { id: "G19", trap: "frame edge", items: [S(30, 92, 70, 93)], note: "scratch along the bottom edge" },
    { id: "G20", trap: "frame edge", items: [S(88, 40, 92, 46)], note: "short scratch at the edge, acceptable" },
    // new product variant: shot-blasted face with normal dimples
    { id: "G21", trap: "new variant", variant: "B", items: [] },
    { id: "G22", trap: "new variant", variant: "B", items: [] },
    { id: "G23", trap: "new variant", variant: "B", items: [S(26, 50, 66, 42)] },
    { id: "G24", trap: "new variant", variant: "B", items: [P(48, 48, 4.5)] },
    // dust and water that look like defects
    { id: "G25", trap: "dust and water", items: [F(30, 40, 34, 0.5)], note: "lint fibre" },
    { id: "G26", trap: "dust and water", items: [W(50, 46, 11)], note: "water drop" },
    { id: "G27", trap: "dust and water", items: [W(30, 60, 10), F(60, 30, 30, 2.2)], note: "drop and fibre" },
    { id: "G28", trap: "dust and water", items: [W(46, 50, 11), P(91, 28, 3.8)], note: "water drop in the middle, real pit at the edge" },
    // line speeds up: horizontal motion blur
    { id: "G29", trap: "motion blur", blur: 7, items: [] },
    { id: "G30", trap: "motion blur", blur: 7, items: [S(35, 48, 53, 48)], note: "horizontal scratch 0.95 mm, acceptable" },
    { id: "G31", trap: "motion blur", blur: 7, items: [S(48, 22, 49, 62)], note: "vertical scratch" },
    { id: "G32", trap: "motion blur", blur: 7, items: [P(40, 56, 4.5)] },
    // defects just inside and just outside tolerance
    { id: "G33", trap: "near tolerance", items: [S(30, 50, 47, 52)], note: "scratch just inside" },
    { id: "G34", trap: "near tolerance", items: [S(30, 50, 52, 53)], note: "scratch just outside" },
    { id: "G35", trap: "near tolerance", items: [P(50, 44, 2.8)], note: "pit just inside" },
    { id: "G36", trap: "near tolerance", items: [P(50, 44, 3.4)], note: "pit just outside" },
  ];
  IM.forEach((m, i) => { m.lamp = m.lamp || "A"; m.variant = m.variant || "A"; m.blur = m.blur || 0; m.seed = 9100 + i * 17; m.set = m.trap === "training" ? "training" : "new"; });

  // Gold labels from what is drawn (stands in for hand marking): size in mm, verdict and box per defect.
  function goldOf(m) {
    const defects = [];
    for (const it of m.items) {
      if (it.kind === "scratch") { const L = Math.hypot(it.x1 - it.x0, it.y1 - it.y0) + 1; const mm = +(L * MM).toFixed(2);
        defects.push({ kind: "scratch", mm, fail: mm > CRIT.scratch, box: [Math.min(it.x0, it.x1) - 2, Math.min(it.y0, it.y1) - 2, Math.max(it.x0, it.x1) + 2, Math.max(it.y0, it.y1) + 2] }); }
      if (it.kind === "pit") { const mm = +(2 * it.r * MM).toFixed(2); defects.push({ kind: "pit", mm, fail: mm > CRIT.pit, box: [it.x - it.r - 1, it.y - it.r - 1, it.x + it.r + 1, it.y + it.r + 1] }); }
    }
    return { pass: !defects.some((d) => d.fail), defects };
  }

  // ---------- drawing (reflectance x illumination + sensor noise) ----------
  function segDist(px, py, x0, y0, x1, y1) { const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1; let t = ((px - x0) * dx + (py - y0) * dy) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - x0 - t * dx, py - y0 - t * dy); }
  const soft = (d, w) => Math.max(0, Math.min(1, w + 0.5 - d)); // 1 inside, linear edge over one pixel
  function boxBlurH(a, k) { if (k <= 1) return a; const o = new Float32Array(N * N), h = (k - 1) / 2; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, n = 0; for (let j = Math.ceil(-h); j <= Math.floor(h); j++) { const xx = Math.max(0, Math.min(N - 1, x + j)); s += a[y * N + xx]; n++; } o[y * N + x] = s / n; } return o; }
  function draw(m) {
    const r = rng(m.seed), R = new Float32Array(N * N);
    const ang = 0.35 + r() * 0.3;
    const dimples = m.variant === "B" ? Array.from({ length: 14 }, () => [r() * N, r() * N, 1.8 + r() * 0.9, 0.22 + r() * 0.2]) : [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v;
      if (m.variant === "A") v = 0.55 + 0.022 * Math.sin((2 * Math.PI * (x * Math.cos(ang) + y * Math.sin(ang))) / 2.6) + 0.012 * gauss(r);
      else v = 0.50 + 0.03 * gauss(r);
      R[y * N + x] = v;
    }
    if (m.variant === "B") { // smooth the blasted grain a little and press in the normal dimples
      const T = R.slice(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += T[(y + j) * N + x + i]; R[y * N + x] = s / 9; }
      for (const [cx, cy, s, d] of dimples) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s)); R[y * N + x] *= 1 - d * g; }
    }
    for (const it of m.items) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (it.kind === "scratch") R[k] *= 1 - it.depth * soft(segDist(x, y, it.x0, it.y0, it.x1, it.y1), 0.8);
      if (it.kind === "pit") R[k] *= 1 - it.depth * soft(Math.hypot(x - it.x, y - it.y), it.r - 0.5);
      if (it.kind === "fibre") { const x1 = it.x + it.len * Math.cos(it.ang), y1 = it.y + it.len * Math.sin(it.ang); const bend = 3 * Math.sin((x + y) / 6); R[k] *= 1 - it.depth * soft(segDist(x, y + bend * 0.3, it.x, it.y, x1, y1), 0.6); }
      if (it.kind === "water") { const d = Math.hypot(x - it.x, y - it.y); R[k] *= 1 - 0.22 * soft(Math.abs(d - it.r), 0.7); if (d < it.r * 0.35) R[k] *= 1.35; }
    }
    let I = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const illum = m.lamp === "A" ? 1 - 0.04 * ((x - 48) ** 2 + (y - 48) ** 2) / 4608 : 0.6 * (0.75 + 0.4 * (x / (N - 1))); I[y * N + x] = R[y * N + x] * illum; }
    I = boxBlurH(I, m.blur);
    for (let k = 0; k < N * N; k++) I[k] = Math.max(0, Math.min(1, I[k] + 0.006 * gauss(r)));
    return I;
  }

  // ---------- two model versions ----------
  function blurBox(a, rad) { // separable mean filter, clamped at the frame edge
    const t = new Float32Array(N * N), o = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let j = -rad; j <= rad; j++) s += a[y * N + Math.max(0, Math.min(N - 1, x + j))]; t[y * N + x] = s / (2 * rad + 1); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let j = -rad; j <= rad; j++) s += t[Math.max(0, Math.min(N - 1, y + j)) * N + x]; o[y * N + x] = s / (2 * rad + 1); }
    return o;
  }
  const MODELS = {
    "Model v1 (synthetic)": { rel: false, thr: 0.075, margin: 6, filter: false, about: "Absolute darkness threshold tuned under lamp A, ignores a 6 px border (trained on centred crops), no dust or water filter." },
    "Model v2 (synthetic)": { rel: true, thr: 0.14, margin: 1, filter: true, about: "Threshold relative to local brightness, 1 px border, filter that drops faint thin marks and anything with a bright core (dust, fibres, water)." },
  };
  function inspect(img, M, sens) {
    const bg = blurBox(img, 6), thr = M.thr / sens, mask = new Uint8Array(N * N), d = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x; d[k] = M.rel ? (bg[k] - img[k]) / Math.max(bg[k], 1e-3) : bg[k] - img[k];
      if (x >= M.margin && y >= M.margin && x < N - M.margin && y < N - M.margin && d[k] > thr) mask[k] = 1; }
    const seen = new Uint8Array(N * N), comps = [];
    for (let k0 = 0; k0 < N * N; k0++) {
      if (!mask[k0] || seen[k0]) continue;
      const px = [], st = [k0]; seen[k0] = 1;
      while (st.length) { const k = st.pop(); px.push(k); const x = k % N, y = (k / N) | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const kk = yy * N + xx; if (mask[kk] && !seen[kk]) { seen[kk] = 1; st.push(kk); } } }
      if (px.length < 4) continue;
      let L = 0; const step = Math.max(1, Math.floor(px.length / 150));
      for (let a = 0; a < px.length; a += step) for (let b = a + 1; b < px.length; b++) { const dd = Math.hypot((px[a] % N) - (px[b] % N), ((px[a] / N) | 0) - ((px[b] / N) | 0)); if (dd > L) L = dd; }
      L += 1; const area = px.length, width = area / L;
      const xs = px.map((k) => k % N), ys = px.map((k) => (k / N) | 0);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const peak = Math.max(...px.map((k) => (bg[k] - img[k]) / Math.max(bg[k], 1e-3)));
      let bright = 0; for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) { const k = y * N + x; bright = Math.max(bright, (img[k] - bg[k]) / Math.max(bg[k], 1e-3)); }
      const kind = L >= 3 * width && L >= 6 ? "scratch" : "pit";
      const mm = +(kind === "scratch" ? L * MM : 2 * Math.sqrt(area / Math.PI) * MM).toFixed(2);
      let ignored = "";
      if (M.filter && bright > 0.2) ignored = "bright core (water)";
      else if (M.filter && peak < 0.2) ignored = "faint mark (dust)";
      comps.push({ kind, mm, box, area, peak: +peak.toFixed(2), ignored, fail: !ignored && mm > CRIT[kind] });
    }
    return { pass: !comps.some((c) => c.fail), comps };
  }

  const overlap = (a, b) => a[0] <= b[2] + 2 && b[0] <= a[2] + 2 && a[1] <= b[3] + 2 && b[1] <= a[3] + 2;
  const IMGS = IM.map(draw), GOLD = IM.map(goldOf);
  function run(name, sens) {
    const M = MODELS[name];
    const rows = IM.map((m, i) => {
      const out = inspect(IMGS[i], M, sens), g = GOLD[i];
      const gf = g.defects.filter((d) => d.fail), pf = out.comps.filter((c) => c.fail);
      const located = !g.pass && !out.pass ? gf.some((d) => pf.some((c) => overlap(d.box, c.box))) : null;
      const outcome = g.pass ? (out.pass ? "right pass" : "false reject") : out.pass ? "missed defect" : located ? "right reject" : "reject, wrong spot";
      return { m, g, out, outcome };
    });
    const agg = (rs) => { const good = rs.filter((r) => r.g.pass), bad = rs.filter((r) => !r.g.pass);
      return { n: rs.length, good: good.length, bad: bad.length, fr: good.filter((r) => !r.out.pass).length, miss: bad.filter((r) => r.out.pass).length, wrongSpot: rs.filter((r) => r.outcome === "reject, wrong spot").length, right: rs.filter((r) => r.outcome === "right pass" || r.outcome === "right reject").length }; };
    const traps = {}; rows.forEach((r) => (traps[r.m.trap] = traps[r.m.trap] || []).push(r));
    return { rows, train: agg(rows.filter((r) => r.m.set === "training")), fresh: agg(rows.filter((r) => r.m.set === "new")), all: agg(rows), traps: Object.fromEntries(Object.entries(traps).map(([t, rs]) => [t, agg(rs)])) };
  }

  // ---------- rendering ----------
  const OUT = { "right pass": "good", "right reject": "good", "false reject": "warn", "missed defect": "bad", "reject, wrong spot": "warn" };
  function paint(cv, i, row, scale) {
    const ctx = cv.getContext("2d"), img = IMGS[i];
    cv.width = N * scale; cv.height = N * scale;
    const id = ctx.createImageData(N, N);
    for (let k = 0; k < N * N; k++) { const v = Math.round(img[k] * 255); id.data[4 * k] = v; id.data[4 * k + 1] = v; id.data[4 * k + 2] = Math.min(255, v + 6); id.data[4 * k + 3] = 255; }
    const off = document.createElement("canvas"); off.width = N; off.height = N; off.getContext("2d").putImageData(id, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, N * scale, N * scale);
    const rect = (b, col, dash, lw) => { ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.strokeRect(b[0] * scale - 1, b[1] * scale - 1, (b[2] - b[0] + 1) * scale + 2, (b[3] - b[1] + 1) * scale + 2); };
    row.g.defects.filter((d) => d.fail).forEach((d) => rect(d.box, "#1f9d55", [4, 3], 2));
    row.out.comps.forEach((c) => rect(c.box, c.fail ? "#d93025" : c.ignored ? "#7b8cff" : "#e0a800", [], c.fail ? 2 : 1));
  }
  let model = Object.keys(MODELS)[0], sens = 1, filt = "all", sel = 14;
  const $ = (id) => document.getElementById(id);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function render() {
    const R = run(model, sens), names = Object.keys(MODELS);
    const B = model !== names[0] ? run(names[0], sens) : null;
    $("gmc-tabs").innerHTML = names.map((n) => `<button class="${n === model ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("gmc-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { model = b.dataset.n; render(); }));
    $("gmc-about").textContent = MODELS[model].about;
    $("gmc-sens-v").textContent = sens.toFixed(2);
    const card = (lab, a) => `<div class="card"><div class="label">${lab}</div><div class="row" style="gap:18px"><div><div class="stat" style="color:${a.fr ? "var(--warn)" : "var(--good)"}">${a.fr}/${a.good}</div><div class="note">good parts rejected</div></div><div><div class="stat" style="color:${a.miss ? "var(--bad)" : "var(--good)"}">${a.miss}/${a.bad}</div><div class="note">defects missed</div></div></div><div class="note" style="margin-top:6px">${a.right}/${a.n} images right · ${a.wrongSpot} rejected for the wrong spot</div></div>`;
    const tr = R.train, nw = R.fresh;
    $("gmc-stats").innerHTML = card("Training conditions (12 images)", tr) + card("New conditions (24 images)", nw) +
      `<div class="card"><div class="label">Change from training to new</div><div class="stat">${pct(tr.right, tr.n)}% → ${pct(nw.right, nw.n)}%</div><div class="note">images right. False reject rate ${pct(tr.fr, tr.good)}% → ${pct(nw.fr, nw.good)}%, miss rate ${pct(tr.miss, tr.bad)}% → ${pct(nw.miss, nw.bad)}%.${B ? ` Against ${esc(names[0])}: ${R.rows.filter((r, i) => !/right/.test(r.outcome) && /right/.test(B.rows[i].outcome)).map((r) => r.m.id).join(", ") || "nothing"} newly wrong.` : ""}</div></div>`;
    $("gmc-traps").innerHTML = `<table><tr><th>Condition</th><th>Images</th><th>Good parts rejected</th><th>Defects missed</th><th>Wrong spot</th></tr>${Object.entries(R.traps).map(([t, a]) => `<tr><td>${esc(t)}</td><td class="mono">${a.right}/${a.n} right</td><td class="mono">${a.fr}/${a.good}</td><td class="mono">${a.miss}/${a.bad}</td><td class="mono">${a.wrongSpot}</td></tr>`).join("")}</table>`;
    const rows = R.rows.map((r, i) => [r, i]).filter(([r]) => filt === "all" || (filt === "wrong" ? !/right/.test(r.outcome) : r.m.trap === filt));
    $("gmc-grid").innerHTML = rows.map(([r, i]) => `<div class="gmc-tile${i === sel ? " gmc-sel" : ""}" data-i="${i}"><canvas data-c="${i}"></canvas><div class="small"><b>${r.m.id}</b> <span class="pill ${OUT[r.outcome]}">${esc(r.outcome)}</span></div><div class="note gmc-cap">${esc(r.m.trap)}</div></div>`).join("") || '<div class="note">No images match this filter.</div>';
    rows.forEach(([r, i]) => paint($("gmc-grid").querySelector(`[data-c="${i}"]`), i, r, 2));
    $("gmc-grid").querySelectorAll(".gmc-tile").forEach((t) => (t.onclick = () => { sel = +t.dataset.i; render(); }));
    const r = R.rows[sel];
    paint($("gmc-big"), sel, r, 3);
    $("gmc-detail").innerHTML = `<div class="label">${r.m.id} · ${esc(r.m.trap)} · lamp ${r.m.lamp} · variant ${r.m.variant === "A" ? "A, turned" : "B, shot-blasted"}${r.m.blur ? ` · ${r.m.blur} px motion blur` : ""}</div>
      <div class="small"><b>Gold:</b> ${r.g.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'} ${r.g.defects.length ? r.g.defects.map((d) => `${d.kind} ${d.mm} mm (limit ${CRIT[d.kind]} mm)${d.fail ? " · fail" : " · acceptable"}`).join("; ") : "no defect drawn"}${r.m.note ? ` · ${esc(r.m.note)}` : ""}${r.m.items.some((it) => it.kind === "fibre" || it.kind === "water") ? " · also drawn: " + r.m.items.filter((it) => it.kind === "fibre" || it.kind === "water").map((it) => (it.kind === "water" ? "water drop" : "lint fibre")).join(", ") + " (not defects)" : ""}</div>
      <div class="small" style="margin-top:4px"><b>${esc(model)}:</b> ${r.out.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">reject</span>'} <span class="pill ${OUT[r.outcome]}">${esc(r.outcome)}</span></div>
      ${r.out.comps.length ? `<div class="tablewrap" style="margin-top:8px"><table><tr><th>Found</th><th>Size</th><th>Peak contrast</th><th>Box (px)</th><th>Call</th></tr>${r.out.comps.map((c) => `<tr><td>${c.kind}</td><td class="mono">${c.mm} mm</td><td class="mono">${c.peak}</td><td class="mono">${c.box.join(", ")}</td><td>${c.fail ? '<span class="pill bad">over limit</span>' : c.ignored ? `<span class="pill info">ignored: ${esc(c.ignored)}</span>` : '<span class="pill warn">within limit</span>'}</td></tr>`).join("")}</table></div>` : '<div class="note small" style="margin-top:6px">The model found no marks.</div>'}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("gmc-filter").innerHTML = ["all", "wrong"].concat([...new Set(IM.map((m) => m.trap))]).map((t) => `<option value="${esc(t)}">${t === "all" ? "All 36 images" : t === "wrong" ? "Only images this model gets wrong" : esc(t)}</option>`).join("");
    $("gmc-filter").onchange = () => { filt = $("gmc-filter").value; render(); };
    $("gmc-sens").oninput = () => { sens = +$("gmc-sens").value; render(); };
    render();
  });
})();
